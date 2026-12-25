/**
 * ACT-CLINEMM-AA-05-29-C1 — INDEPENDENT COMPARATOR.
 *
 * It compares two INDEPENDENTLY PRODUCED row files:
 *   - the REAL production rows the witness emitted from the incumbent seams
 *     (`AA0529C1_OBS|key|field=value|...`), and
 *   - the COMPILED ORACLE rows the Dafny decision relation printed
 *     (`AA0529C1_MODEL|key|published=..|reason=..`).
 *
 * The production rows are NEVER derived from the oracle: they are emitted only
 * after a real seam observation. The oracle rows are labelled MODEL_ONLY and can
 * never satisfy a direct-row obligation.
 *
 * The roster below is FROZEN before comparison and declares, per mandatory
 * direct case, the required field set. The comparator rejects missing, extra,
 * duplicate, malformed and unrecognized rows, and enforces the cross-field
 * consistency of the production rows.
 */

export interface ParsedRow {
	readonly kind: "OBS" | "MODEL"
	readonly key: string
	readonly fields: Record<string, string>
}

/** Frozen mandatory roster: case key -> required production fields. */
export const REQUIRED_DIRECT: Record<string, string[]> = {
	"entry-red-incumbent": ["inspectionStatus", "subjectsObserved", "artifactsBefore", "artifactsAfter", "published"],
	"entry-red-extra-field": ["refused", "artifactsCreated"],
	"entry-green": ["published", "artifactsCreated", "receiptSchemaBound", "observedHeadBound"],
	"entry-ablation": ["refused", "reason", "artifactsCreated", "receiptMinted"],
	"positive-clean": ["published", "headBound", "treeBound", "branchBound", "readbackDigestMatches", "workspaceUnchanged"],
	"positive-dirty": ["published", "dirtyTrue", "stagedTrue", "unstagedTrue", "untrackedTrue", "dirtyStatePreserved"],
	"authority-observation-not-publication": ["observationPermitted", "publicationRefused", "reason", "artifactsCreated"],
	"authority-wrong-principal": ["refused", "reason", "artifactsCreated"],
	"authority-absent-observation": ["refused", "reason", "artifactsCreated"],
	"authority-revoked-at-commit": ["refused", "reason", "artifactsCreated"],
	"authority-cancelled": ["cancelled", "artifactsCreated", "receiptMinted"],
	"closed-input": ["attempts", "allRefused", "artifactsCreated"],
	"closed-hostile-operation-id": ["published", "remoteNameMatchesFixedGrammar", "nameEscapesDestination"],
	"closed-refused-observation": ["refused", "reason", "artifactsCreated", "receiptMinted"],
	"lifecycle-replaced-destination": ["refused", "reason", "artifactsCreated"],
	"lifecycle-disposed-grant": ["disposedAuthorizesNothing"],
	"lifecycle-collision-regular": ["refused", "reason", "existingEntryUntouched"],
	"lifecycle-idempotent-replay": ["firstPublished", "secondPublished", "artifacts", "sameReceiptName"],
	"lifecycle-symlink": ["refused", "reason", "targetSurvived"],
	"lifecycle-hardlink": ["refused", "reason"],
	"lifecycle-readback-mismatch": ["failed", "reason", "receiptMinted"],
	"receipt-semantics": [
		"published",
		"receiptKindBound",
		"nonAuthoritativeAssurance",
		"sessionBound",
		"taskBound",
		"rawPathDisclosed",
	],
	"receipt-historical-clean": ["published", "persistedDirtyFalse", "currentStateDirty"],
	"conservation-tool-closed": ["toolRegistered", "validInputAccepted", "invalidInputRejected", "deniedNoFallback"],
	"conservation-repo-unchanged": ["published", "statusBeforeEmpty", "statusAfterEmpty", "headUnchanged"],
	"conservation-bounds": ["receiptBounded", "refusedAtLimit", "reason"],
}

/** Cases whose production row MUST agree with an oracle decision row. */
export const CORRESPONDENCE: Record<string, { publishedField: string; reasonField?: string }> = {
	"entry-green": { publishedField: "published" },
	"entry-ablation": { publishedField: "refused", reasonField: "reason" },
	"positive-dirty": { publishedField: "published" },
	"authority-observation-not-publication": { publishedField: "publicationRefused", reasonField: "reason" },
	"authority-wrong-principal": { publishedField: "refused", reasonField: "reason" },
	"authority-absent-observation": { publishedField: "refused", reasonField: "reason" },
	"authority-revoked-at-commit": { publishedField: "refused", reasonField: "reason" },
	"authority-cancelled": { publishedField: "cancelled" },
	"closed-refused-observation": { publishedField: "refused", reasonField: "reason" },
	"lifecycle-replaced-destination": { publishedField: "refused", reasonField: "reason" },
	"lifecycle-collision-regular": { publishedField: "refused", reasonField: "reason" },
	"lifecycle-symlink": { publishedField: "refused", reasonField: "reason" },
	"lifecycle-hardlink": { publishedField: "refused", reasonField: "reason" },
	"lifecycle-readback-mismatch": { publishedField: "failed", reasonField: "reason" },
	"conservation-bounds": { publishedField: "refusedAtLimit", reasonField: "reason" },
}

const OBS_GRAMMAR = /^AA0529C1_OBS\|([a-z0-9-]+)\|(.+)$/
const MODEL_GRAMMAR = /^AA0529C1_MODEL\|([a-z0-9-]+)\|published=(true|false)\|reason=([a-z_]+)$/

export function parseRows(text: string): { rows: ParsedRow[]; malformed: string[] } {
	const rows: ParsedRow[] = []
	const malformed: string[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const obs = OBS_GRAMMAR.exec(line)
		if (obs !== null) {
			const fields: Record<string, string> = {}
			let bad = false
			for (const part of obs[2].split("|")) {
				const eq = part.indexOf("=")
				if (eq <= 0) {
					bad = true
					break
				}
				fields[part.slice(0, eq)] = part.slice(eq + 1)
			}
			if (bad) malformed.push(line)
			else rows.push({ kind: "OBS", key: obs[1], fields })
			continue
		}
		const model = MODEL_GRAMMAR.exec(line)
		if (model !== null) {
			rows.push({ kind: "MODEL", key: model[1], fields: { published: model[2], reason: model[3] } })
			continue
		}
		malformed.push(line)
	}
	return { rows, malformed }
}

export interface ComparisonResult {
	readonly ok: boolean
	readonly failures: string[]
	readonly matchedCorrespondence: number
}

/** The independent comparison. Pure: it only reads the two row collections. */
export function compare(productionText: string, modelText: string): ComparisonResult {
	const failures: string[] = []
	const prod = parseRows(productionText)
	const model = parseRows(modelText)
	if (prod.malformed.length > 0) failures.push(`malformed_production_rows:${prod.malformed.length}`)
	if (model.malformed.length > 0) failures.push(`malformed_model_rows:${model.malformed.length}`)

	const prodByKey = new Map<string, ParsedRow>()
	for (const row of prod.rows) {
		if (row.kind !== "OBS") continue
		if (prodByKey.has(row.key)) failures.push(`duplicate_production_row:${row.key}`)
		prodByKey.set(row.key, row)
	}
	const modelByKey = new Map<string, ParsedRow>()
	for (const row of model.rows) {
		if (row.kind !== "MODEL") continue
		if (modelByKey.has(row.key)) failures.push(`duplicate_model_row:${row.key}`)
		modelByKey.set(row.key, row)
	}

	for (const [key, required] of Object.entries(REQUIRED_DIRECT)) {
		const row = prodByKey.get(key)
		if (row === undefined) {
			failures.push(`missing_direct_row:${key}`)
			continue
		}
		for (const field of required) {
			if (!(field in row.fields)) failures.push(`missing_field:${key}.${field}`)
		}
	}
	for (const key of prodByKey.keys()) {
		if (!(key in REQUIRED_DIRECT)) failures.push(`unrecognized_direct_row:${key}`)
	}
	for (const key of modelByKey.keys()) {
		if (!(key in CORRESPONDENCE) && !key.startsWith("model-")) failures.push(`unrecognized_model_row:${key}`)
	}

	for (const [key, row] of prodByKey) {
		const f = row.fields
		if (f.published === "true" && f.artifactsCreated === "0") failures.push(`published_without_artifact:${key}`)
		if (f.published === "true" && f.receiptMinted === "false") failures.push(`published_without_receipt:${key}`)
		if (f.refused === "true" && f.receiptMinted === "true") failures.push(`refused_but_receipt_minted:${key}`)
		if (f.cancelled === "true" && f.artifactsCreated !== undefined && f.artifactsCreated !== "0") {
			failures.push(`cancelled_but_wrote:${key}`)
		}
		if (f.existingEntryUntouched === "false") failures.push(`collision_clobbered_entry:${key}`)
		if (f.nameEscapesDestination === "true") failures.push(`hostile_name_escaped:${key}`)
		if (f.rawPathDisclosed === "true") failures.push(`raw_path_disclosed:${key}`)
		if (key === "receipt-semantics" && f.nonAuthoritativeAssurance !== "true") {
			failures.push(`receipt_not_marked_non_authoritative:${key}`)
		}
		// The receipt must be bound to the CURRENT session, the CURRENT task and
		// the OBSERVED subject: a receipt that is not so bound is not this
		// invocation's evidence.
		if (key === "receipt-semantics" && f.sessionBound !== "true") {
			failures.push(`receipt_not_bound_to_current_session:${key}`)
		}
		if (key === "receipt-semantics" && f.taskBound !== "true") {
			failures.push(`receipt_not_bound_to_current_task:${key}`)
		}
		if (key === "receipt-semantics" && f.observedHeadBound !== "true") {
			failures.push(`receipt_not_bound_to_observed_subject:${key}`)
		}
		if (key === "closed-input" && f.allRefused !== "true") failures.push(`closed_input_not_refused:${key}`)
		if (key === "entry-red-incumbent" && f.artifactsAfter !== "0") {
			failures.push(`incumbent_route_created_artifact:${key}`)
		}
		if (key === "conservation-repo-unchanged" && (f.statusAfterEmpty !== "true" || f.headUnchanged !== "true")) {
			failures.push(`audited_repository_mutated:${key}`)
		}
		if (key === "receipt-historical-clean" && f.currentStateDirty !== "true") {
			failures.push(`later_state_not_observed_dirty:${key}`)
		}
		if (f.reason !== undefined && f.published === "true") failures.push(`published_with_refusal_reason:${key}`)
	}

	let matched = 0
	for (const [key, contract] of Object.entries(CORRESPONDENCE)) {
		const prodRow = prodByKey.get(key)
		const modelRow = modelByKey.get(key)
		if (prodRow === undefined || modelRow === undefined) continue
		const modelPublished = modelRow.fields.published === "true"
		const refusalFieldTrue = prodRow.fields[contract.publishedField] === "true"
		const prodPublished = contract.publishedField === "published" ? refusalFieldTrue : !refusalFieldTrue
		if (prodPublished !== modelPublished) failures.push(`published_mismatch:${key}`)
		if (contract.reasonField !== undefined) {
			const reason = prodRow.fields[contract.reasonField]
			if (reason === undefined) failures.push(`missing_reason:${key}`)
			else if (reason !== modelRow.fields.reason) {
				failures.push(`reason_mismatch:${key}:${reason}!=${modelRow.fields.reason}`)
			}
		}
		matched += 1
	}

	return { ok: failures.length === 0, failures, matchedCorrespondence: matched }
}

