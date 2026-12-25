/**
 * ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 (W3) — STRICT COMPOSED COMPARATOR.
 *
 * Consumes TWO INDEPENDENTLY PRODUCED row sets:
 *   - the COMPILED ORACLE rows the proved composed relation printed
 *     (`AA0529C2C1_MODEL|key|status=..|reason=..|published=..|duplicate=..|
 *      createdCount=..|createdBytes=..|phase=..|phaseConsistent=..`), and
 *   - the LITERAL ACTUAL OBSERVATION rows the real production seam emitted
 *     (`AA0529C2C1_OBS|key|field=value|...`).
 *
 * It is STRICT and TYPED: it validates the exact case roster, the exact typed
 * field set of every MODEL row, the frozen required field set of every OBS row,
 * and the load-bearing correspondence between the composed model's expected
 * effect and the actual observed effect — including the POST-CREATION residual
 * (count AND bytes) and the derived `published` / `duplicate` facts.
 *
 * It rejects: a missing / extra / duplicate / malformed / unknown row, a
 * missing / extra / wrong-type field, any load-bearing value mismatch, promotion
 * of a MODEL_ONLY key to an observation, and an invented observation. It rejects
 * the superseded published/reason-only projection and a residual-zero false
 * agreement.
 */

export interface ParsedRow {
	readonly kind: "MODEL" | "OBS"
	readonly key: string
	readonly fields: Record<string, string>
}

/** The composed model roster (28 keys) — frozen before comparison. */
export const MODEL_ROSTER: readonly string[] = [
	"r6-oversize-post-commit-readback-refused",
	"comp-partial-write-failed-leaf",
	"comp-write-failed-pre-mutation",
	"a1-observation-grant-only",
	"a1-grant-stale-at-commit",
	"a1-positive-independent-grant",
	"a2-foreign-session-grant",
	"a2-grant-revoked-at-commit",
	"a2-cancelled-before-commit",
	"b1-exact-replay-persisted",
	"b1-recomputed-digest-wrong-subject-refused",
	"b1-malformed-candidates-refused",
	"b2-same-invocation-changed-subject-conflict",
	"b2-fresh-operation-distinct",
	"c1-production-containment-unsupported-guard",
	"c1-leaf-symlink-refused",
	"c1-nonregular-collision-refused",
	"c2-readback-mismatch-no-success",
	"c2-oversize-persisted-bounded-read",
	"d1-count-limit",
	"d1-replay-conserves",
	"r1-incomplete-scan-at-cap-refuses",
	"r2-incomplete-inventory-below-cap-refuses",
	"r3-complete-scan-under-cap-positive",
	"r4a-exact-boundary-at-cap-refuses",
	"r4b-final-allowed-slot-admits",
	"r5-enumeration-failure-refuses",
	"r7-ordinary-host-withholds-write-and-replay",
]

/** Every MODEL row must carry EXACTLY these typed fields. */
export const MODEL_FIELDS: readonly string[] = [
	"status",
	"reason",
	"published",
	"duplicate",
	"createdCount",
	"createdBytes",
	"phase",
	"phaseConsistent",
]

const STATUS_VALUES = new Set(["published", "refused", "failed", "cancelled"])
const PHASE_VALUES = new Set(["pre-mutation", "replay-no-create", "created-leaf"])
const BOOLS = new Set(["true", "false"])

/** Frozen required OBS field set per direct case key (successor roster). */
export const OBS_REQUIRED: Record<string, readonly string[]> = {
	"r1-incomplete-scan-at-cap-refuses": [
		"containmentPremise",
		"scanReadBudget",
		"configuredLimit",
		"totalEntriesBefore",
		"actualRetainedBefore",
		"actualRetainedBytesBefore",
		"prefixEntriesRead",
		"prefixRetained",
		"eofObservedInBudget",
		"status",
		"reason",
		"actualRetainedAfter",
		"actualRetainedBytesAfter",
		"totalEntriesAfter",
		"artifactsCreated",
	],
	"r2-incomplete-inventory-below-cap-refuses": [
		"containmentPremise",
		"scanReadBudget",
		"totalEntriesBefore",
		"actualRetainedBefore",
		"underCap",
		"prefixEntriesRead",
		"prefixRetained",
		"eofObservedInBudget",
		"status",
		"reason",
		"actualRetainedAfter",
		"actualRetainedBytesAfter",
	],
	"r3-complete-scan-under-cap-positive": [
		"containmentPremise",
		"scanReadBudget",
		"totalEntriesBefore",
		"actualRetainedBefore",
		"unrelatedEntries",
		"eofObservedInBudget",
		"prefixEntriesRead",
		"status",
		"actualRetainedAfter",
		"actualRetainedBytesBefore",
		"actualRetainedBytesAfter",
		"byteDelta",
		"reportedSizeBytes",
		"unrelatedConserved",
	],
	"r4a-exact-boundary-at-cap-refuses": [
		"containmentPremise",
		"configuredLimit",
		"actualRetainedBefore",
		"eofObservedInBudget",
		"status",
		"reason",
		"actualRetainedAfter",
	],
	"r4b-final-allowed-slot-admits": [
		"containmentPremise",
		"configuredLimit",
		"actualRetainedBefore",
		"totalEntriesBefore",
		"eofObservedInBudget",
		"status",
		"actualRetainedAfter",
		"byteDelta",
	],
	"r4c-just-over-budget-refuses": [
		"containmentPremise",
		"scanReadBudget",
		"totalEntriesBefore",
		"actualRetainedBefore",
		"underCap",
		"eofObservedInBudget",
		"status",
		"reason",
		"actualRetainedAfter",
	],
	"r5-enumeration-failure-refuses": [
		"containmentPremise",
		"status",
		"reason",
		"actualRetainedBefore",
		"actualRetainedAfter",
		"artifactsCreated",
		"unrelatedConserved",
	],
	"r5b-reconstruction-preserves-occupancy": [
		"containmentPremise",
		"actualRetainedBefore",
		"status",
		"actualRetainedAfter",
		"replayStatus",
		"replayDuplicate",
		"actualRetainedAfterReplay",
		"byteDeltaOnReplay",
	],
	"r6-oversize-post-commit-readback-refused": [
		"containmentPremise",
		"status",
		"reason",
		"published",
		"readbackOpens",
		"readBytes",
		"readBudget",
		"faultSourceBytes",
		"residualArtifacts",
		"residualBytes",
		"duplicateSuccess",
	],
	"r7-ordinary-host-withholds-write-and-replay": [
		"ordinaryContainment",
		"ordinaryGrantRevisionPresent",
		"ordinaryPublicationCapabilityPresent",
		"writeStatus",
		"writeReason",
		"artifactsAfterWrite",
		"fixturePremisePublishStatus",
		"replayStatus",
		"replayReason",
		"replayDuplicateSuccess",
		"occupiedBeforeReplay",
		"occupiedAfterReplay",
		"inspectStatus",
		"inspectSubjectMatches",
	],
}

/** The observed-case roster — every key that MUST appear exactly once. */
export const OBS_ROSTER: readonly string[] = Object.keys(OBS_REQUIRED)

/**
 * DIRECT correspondence: for each shared key, the set of (model field -> value
 * derived from the OBSERVED row) that MUST be equal. These are the load-bearing
 * composed-effect facts; EVERY one must agree. `published` / `duplicate` are
 * derived from the ACTUAL returned status / flag (the corrected successor
 * polarity), never from a model assertion.
 */
export type ObsDerivation = (f: Record<string, string>) => string
export const DIRECT: Record<string, ReadonlyArray<{ readonly m: string; readonly o: ObsDerivation }>> = {
	"r1-incomplete-scan-at-cap-refuses": [
		{ m: "status", o: (f) => f.status },
		{ m: "reason", o: (f) => f.reason },
		{ m: "published", o: (f) => (f.status === "published" ? "true" : "false") },
		{ m: "createdCount", o: (f) => String(Number(f.actualRetainedAfter) - Number(f.actualRetainedBefore)) },
		{ m: "createdBytes", o: (f) => String(Number(f.actualRetainedBytesAfter) - Number(f.actualRetainedBytesBefore)) },
	],
	"r2-incomplete-inventory-below-cap-refuses": [
		{ m: "status", o: (f) => f.status },
		{ m: "reason", o: (f) => f.reason },
		{ m: "published", o: (f) => (f.status === "published" ? "true" : "false") },
		{ m: "createdCount", o: (f) => String(Number(f.actualRetainedAfter) - Number(f.actualRetainedBefore)) },
	],
	"r3-complete-scan-under-cap-positive": [
		{ m: "status", o: (f) => f.status },
		{ m: "published", o: (f) => (f.status === "published" ? "true" : "false") },
		{ m: "createdCount", o: (f) => String(Number(f.actualRetainedAfter) - Number(f.actualRetainedBefore)) },
		{ m: "createdBytes", o: (f) => f.byteDelta },
	],
	"r4a-exact-boundary-at-cap-refuses": [
		{ m: "status", o: (f) => f.status },
		{ m: "reason", o: (f) => f.reason },
		{ m: "createdCount", o: (f) => String(Number(f.actualRetainedAfter) - Number(f.actualRetainedBefore)) },
	],
	"r4b-final-allowed-slot-admits": [
		{ m: "status", o: (f) => f.status },
		{ m: "published", o: (f) => (f.status === "published" ? "true" : "false") },
		{ m: "createdBytes", o: (f) => f.byteDelta },
	],
	"r5-enumeration-failure-refuses": [
		{ m: "status", o: (f) => f.status },
		{ m: "reason", o: (f) => f.reason },
		{ m: "createdCount", o: (f) => f.artifactsCreated },
	],
	"r6-oversize-post-commit-readback-refused": [
		{ m: "status", o: (f) => f.status },
		{ m: "reason", o: (f) => f.reason },
		{ m: "published", o: (f) => f.published },
		{ m: "duplicate", o: (f) => f.duplicateSuccess },
		{ m: "createdCount", o: (f) => f.residualArtifacts },
		{ m: "createdBytes", o: (f) => f.residualBytes },
	],
	"r7-ordinary-host-withholds-write-and-replay": [
		{ m: "status", o: (f) => f.writeStatus },
		{ m: "reason", o: (f) => f.writeReason },
	],
}

/** Observed rows that have NO model-expected row (must still be present+valid). */
export const OBSERVED_ONLY: readonly string[] = [
	"r4c-just-over-budget-refuses",
	"r5b-reconstruction-preserves-occupancy",
]

export interface CompareResult {
	readonly ok: boolean
	readonly failures: readonly string[]
	readonly modelRows: number
	readonly observedRows: number
	readonly directRequired: number
	readonly directMatched: number
	readonly modelOnly: number
}

function parseRows(text: string, kind: "MODEL" | "OBS", failures: string[]): ParsedRow[] {
	const rows: ParsedRow[] = []
	const prefix = `AA0529C2C1_${kind}|`
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line === "") continue
		if (!line.startsWith(prefix)) continue
		const parts = line.slice(prefix.length).split("|")
		const key = parts[0]
		if (key === undefined || key === "") {
			failures.push(`malformed_key:${line.slice(0, 24)}`)
			continue
		}
		const fields: Record<string, string> = {}
		let malformed = false
		for (const pair of parts.slice(1)) {
			const idx = pair.indexOf("=")
			if (idx <= 0) {
				malformed = true
				break
			}
			const name = pair.slice(0, idx)
			if (name in fields) {
				failures.push(`duplicate_field:${kind}:${key}:${name}`)
				malformed = true
				break
			}
			fields[name] = pair.slice(idx + 1)
		}
		if (malformed) {
			failures.push(`malformed_row:${kind}:${key}`)
			continue
		}
		rows.push({ kind, key, fields })
	}
	return rows
}

function checkRoster(
	rows: ParsedRow[],
	expected: readonly string[],
	kind: "MODEL" | "OBS",
	failures: string[],
): Map<string, ParsedRow> {
	const seen = new Map<string, ParsedRow>()
	const allowed = new Set(expected)
	for (const row of rows) {
		if (!allowed.has(row.key)) {
			failures.push(`unknown_key:${kind}:${row.key}`)
			continue
		}
		if (seen.has(row.key)) {
			failures.push(`duplicate_row:${kind}:${row.key}`)
			continue
		}
		seen.set(row.key, row)
	}
	for (const key of expected) {
		if (!seen.has(key)) failures.push(`missing_row:${kind}:${key}`)
	}
	return seen
}

export function compare(modelText: string, obsText: string): CompareResult {
	const failures: string[] = []
	const modelRows = parseRows(modelText, "MODEL", failures)
	const obsRows = parseRows(obsText, "OBS", failures)
	const modelByKey = checkRoster(modelRows, MODEL_ROSTER, "MODEL", failures)
	const obsByKey = checkRoster(obsRows, OBS_ROSTER, "OBS", failures)

	// Typed MODEL field validation.
	for (const [key, row] of modelByKey) {
		for (const field of MODEL_FIELDS) {
			if (!(field in row.fields)) failures.push(`model_missing_field:${key}:${field}`)
		}
		for (const field of Object.keys(row.fields)) {
			if (!MODEL_FIELDS.includes(field)) failures.push(`model_extra_field:${key}:${field}`)
		}
		if (row.fields.status !== undefined && !STATUS_VALUES.has(row.fields.status)) {
			failures.push(`model_bad_status:${key}:${row.fields.status}`)
		}
		for (const boolField of ["published", "duplicate", "phaseConsistent"]) {
			const val = row.fields[boolField]
			if (val !== undefined && !BOOLS.has(val)) failures.push(`model_bad_bool:${key}:${boolField}:${val}`)
		}
		if (row.fields.phase !== undefined && !PHASE_VALUES.has(row.fields.phase)) {
			failures.push(`model_bad_phase:${key}:${row.fields.phase}`)
		}
		for (const natField of ["createdCount", "createdBytes"]) {
			const val = row.fields[natField]
			if (val !== undefined && !/^\d+$/.test(val)) failures.push(`model_bad_nat:${key}:${natField}:${val}`)
		}
		if (row.fields.phaseConsistent === "false") failures.push(`model_phase_inconsistent:${key}`)
	}

	// OBS frozen required-field + extra-field validation.
	for (const [key, row] of obsByKey) {
		const required = OBS_REQUIRED[key]
		if (required === undefined) continue
		for (const field of required) {
			if (!(field in row.fields)) failures.push(`obs_missing_field:${key}:${field}`)
		}
		for (const field of Object.keys(row.fields)) {
			if (!required.includes(field)) failures.push(`obs_extra_field:${key}:${field}`)
		}
	}

	// Direct composed-effect correspondence.
	let directRequired = 0
	let directMatched = 0
	for (const [key, checks] of Object.entries(DIRECT)) {
		const model = modelByKey.get(key)
		const obs = obsByKey.get(key)
		if (model === undefined || obs === undefined) continue
		for (const { m, o } of checks) {
			directRequired += 1
			const expected = model.fields[m]
			const actual = o(obs.fields)
			if (expected === undefined) {
				failures.push(`direct_missing_model_field:${key}:${m}`)
				continue
			}
			if (expected !== actual) {
				failures.push(`direct_mismatch:${key}:${m}:expected=${expected}:observed=${actual}`)
			} else {
				directMatched += 1
			}
		}
	}

	// Residual-zero false agreement guard for R6 (the superseded projection).
	const r6 = obsByKey.get("r6-oversize-post-commit-readback-refused")
	if (r6 !== undefined) {
		if (r6.fields.residualArtifacts === "0") failures.push("r6_residual_zero_false_agreement")
		if (r6.fields.published !== "false") failures.push("r6_false_published_success")
		if (r6.fields.duplicateSuccess !== "false") failures.push("r6_false_duplicate_success")
		if (!(Number(r6.fields.residualBytes) > 0)) failures.push("r6_residual_bytes_not_positive")
		if (Number(r6.fields.readBytes) > Number(r6.fields.readBudget)) failures.push("r6_read_bytes_over_budget")
	}

	// Cross-field OBS consistency: bounded-scan EOF fact must agree with the
	// measured inventory size and the read budget. A fixture with MORE directory
	// entries than the bounded read budget cannot observe EOF inside that budget,
	// so a claimed EOF there is internally impossible (rejects a false EOF on an
	// incomplete inventory with the same prefix and occupancy).
	for (const [, row] of obsByKey) {
		const total = row.fields.totalEntriesBefore
		const budget = row.fields.scanReadBudget
		const eof = row.fields.eofObservedInBudget
		if (total !== undefined && budget !== undefined && eof !== undefined) {
			if (Number(total) > Number(budget) && eof === "true") {
				failures.push(`incomplete_scan_false_eof:${row.key}:total=${total}:budget=${budget}`)
			}
		}
	}

	// Ordinary production route (R7) must fail closed: unsupported containment,
	// NO grant/capability, BOTH write and replay withheld, zero growth, and the
	// read-only Git inspection conserved.
	const r7 = obsByKey.get("r7-ordinary-host-withholds-write-and-replay")
	if (r7 !== undefined) {
		if (r7.fields.ordinaryContainment !== "unsupported") failures.push("r7_ordinary_containment_not_unsupported")
		if (r7.fields.ordinaryGrantRevisionPresent !== "false") failures.push("r7_false_ordinary_grant")
		if (r7.fields.ordinaryPublicationCapabilityPresent !== "false") failures.push("r7_false_ordinary_capability")
		if (r7.fields.writeStatus !== "refused") failures.push("r7_ordinary_write_not_withheld")
		if (r7.fields.replayStatus !== "refused") failures.push("r7_ordinary_replay_not_withheld")
		if (r7.fields.replayDuplicateSuccess !== "false") failures.push("r7_ordinary_false_duplicate")
		if (r7.fields.artifactsAfterWrite !== "0") failures.push("r7_ordinary_write_created_artifact")
		if (r7.fields.occupiedBeforeReplay !== r7.fields.occupiedAfterReplay) failures.push("r7_ordinary_readonly_growth")
	}

	const modelOnly = MODEL_ROSTER.filter((k) => !(k in DIRECT)).length
	return {
		ok: failures.length === 0,
		failures,
		modelRows: modelByKey.size,
		observedRows: obsByKey.size,
		directRequired,
		directMatched,
		modelOnly,
	}
}
