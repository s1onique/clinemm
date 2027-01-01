/**
 * ALM-05 typed policy refusal — D/E/R/T CORRESPONDENCE COLLECTORS.
 *
 * ACT-CLINEMM-ALM-05-C8 (W3b).
 *
 * Collectors turn ACTUAL artifacts into correspondence rows keyed by the
 * frozen manifest (alm05.correspondence.manifest.ts). They are FAIL-CLOSED:
 * a missing, duplicate, malformed or foreign input yields an explicit
 * rejection reason and never a partial acceptance.
 *
 *   D — the verified oracle's own stdout (tab-separated rows) + its exit code.
 *   E — the Elm refusal vocabulary extracted INDEPENDENTLY from Domain.elm and
 *       compared both ways with the production TS closed projection.
 *   R/T — observed receiving / conservation facts, bound to a source digest.
 *
 * Collectors never import oracle outputs into runtime arms and never mint a
 * verdict: the independent validator (status/alm05.correspondence.validator.ts)
 * decides acceptance from the manifest + these rows alone.
 */
import {
	ALM05_D_COLUMNS,
	ALM05_D_SUBKEYS,
	type Alm05CorrespondenceArm,
	type Alm05DSubkey,
} from "./alm05.correspondence.manifest.ts"
// C11/W2a (c11-e-q05): the GENUINE production closed helper/decoder the E arm
// must MEASURE — never a replica and never a manifest constant.
import {
	createPolicyRefusal as alm05CreatePolicyRefusal,
	decodePolicyRefusal as alm05DecodePolicyRefusal,
	isHostPolicyRefusalReason as alm05IsHostPolicyRefusalReason,
} from "../../../sdk/packages/shared/src/llms/tools"

/**
 * Producer provenance of ONE observation (C9/R1).
 *
 * The producer binds its output to the subject it actually observed: the source
 * digest frozen BEFORE the producer ran, the invocation/run identity, the
 * witness identity and the occurrence the witness actually exercised. The
 * collector only VERIFIES this binding; it never mints it and never re-binds a
 * stale observation to the current run.
 */
export interface Alm05ObservationProvenance {
	readonly sourceDigest: string
	readonly runId: string
	readonly witnessId: string
	readonly occurrence: string
}

/** One comparable correspondence observation, carrying its producer provenance. */
export interface Alm05CorrespondenceObservation {
	readonly arm: "R" | "T"
	readonly key: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
	/** Producer provenance. REQUIRED: an observation without it is refused. */
	readonly provenance?: Alm05ObservationProvenance
}

/** The frozen run identity an observation set is validated against. */
export interface Alm05ObservationRunBinding {
	readonly sourceDigest: string
	readonly runId: string
}

/** One collected row (digest-bound). */
export interface Alm05CollectedRow {
	readonly arm: Alm05CorrespondenceArm
	readonly key: string
	readonly sourceDigest: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
}

export interface Alm05CollectionResult {
	readonly rows: readonly Alm05CollectedRow[]
	readonly reasons: readonly string[]
}

const D_SUBKEY_SET: ReadonlySet<string> = new Set<string>(ALM05_D_SUBKEYS)

/** A source digest is exactly 64 lowercase hex characters. */
const SOURCE_DIGEST_PATTERN = /^[0-9a-f]{64}$/

/**
 * The ONLY documented non-row lines the verified oracle legitimately writes to
 * stdout. Anything else that is neither a well-formed oracle row nor one of
 * these exact diagnostics is REFUSED — unknown, row-shaped malformed and
 * foreign data are never silently skipped (C9/R1).
 */
export const ALM05_D_ALLOWED_NON_ROW_LINES: readonly RegExp[] = [
	/^Dafny program verifier did not attempt verification$/,
	/^Dafny program verifier finished with \d+ verified, \d+ errors?$/,
]

/**
 * Strict parse of the oracle's DIRECT exit evidence. Non-numeric, negative,
 * signed, padded or trailing-garbage text is refused instead of being
 * permissively parsed (C9/R1: no `parseInt("0abc") === 0` acceptance).
 */
export function parseAlm05OracleExitEvidence(raw: string): {
	readonly exitCode?: number
	readonly reason?: string
} {
	const trimmed = raw.trim()
	if (!/^(0|[1-9][0-9]{0,2})$/.test(trimmed)) {
		return { reason: `oracle_exit_malformed:${JSON.stringify(trimmed.slice(0, 32))}` }
	}
	return { exitCode: Number.parseInt(trimmed, 10) }
}

/**
 * Parse an observation ARTIFACT (the JSONL the emitter writes, or a JSON array
 * of the same records). A malformed line is a rejection reason — never dropped.
 */
export function parseAlm05ObservationArtifact(raw: string): {
	readonly observations: readonly Alm05CorrespondenceObservation[]
	readonly reasons: readonly string[]
} {
	const reasons: string[] = []
	const trimmed = raw.trim()
	if (trimmed.length === 0) return { observations: [], reasons: ["observations_empty"] }
	if (trimmed.startsWith("[")) {
		try {
			const parsed: unknown = JSON.parse(trimmed)
			if (!Array.isArray(parsed)) return { observations: [], reasons: ["observations_not_array"] }
			return { observations: parsed as Alm05CorrespondenceObservation[], reasons }
		} catch {
			return { observations: [], reasons: ["observations_unreadable"] }
		}
	}
	const observations: Alm05CorrespondenceObservation[] = []
	const lines = trimmed.split(/\r?\n/)
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!
		if (line.trim().length === 0) continue
		try {
			const parsed: unknown = JSON.parse(line)
			if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
				reasons.push(`observation_artifact_malformed_line:${i + 1}`)
				continue
			}
			observations.push(parsed as Alm05CorrespondenceObservation)
		} catch {
			reasons.push(`observation_artifact_malformed_line:${i + 1}`)
		}
	}
	return { observations, reasons }
}

/** Map a D subkey to the Q key it serves (frozen manifest binding). */
export const ALM05_D_SUBKEY_TO_QKEY: Readonly<Record<Alm05DSubkey, string>> = {
	Q01_host_pre_dispatch_refusal: "Q01",
	Q02_operator_decline: "Q02",
	Q03_tool_failure: "Q03",
	Q03b_canceled: "Q03b",
	Q04_forged_untrusted_payload: "Q04",
	Q05_unknown_reason: "Q05",
	Q05b_stale_occurrence: "Q05b",
	Q05c_stale_generation: "Q05c",
	Q06_unknown_dispatch: "Q06",
	Q06b_partial_dispatch: "Q06b",
	Q06c_started_dispatch: "Q06c",
	Q14_admitted_unknown_exec: "Q14",
	Q16_not_host_deny_decision: "Q16",
}

/**
 * D collector — consume the ACTUAL verified-oracle stdout.
 *
 * The oracle emits one tab-separated row per named candidate:
 *   <subkey>\t<resultClass>\t<admitted>\t... (12 columns after the name)
 * Any non-row line (e.g. the "Dafny program verifier ..." preamble) is ignored.
 * A non-zero exit, a missing subkey, a duplicate subkey, a malformed row or an
 * unknown subkey is a rejection reason (fail-closed).
 */
export function collectAlm05DCorrespondence(input: {
	readonly oracleStdout: string
	readonly exitCode: number
	readonly sourceDigest: string
}): Alm05CollectionResult {
	const reasons: string[] = []
	if (!Number.isInteger(input.exitCode)) {
		reasons.push(`oracle_exit_malformed:${String(input.exitCode)}`)
	} else if (input.exitCode !== 0) {
		reasons.push(`oracle_exit_nonzero:${input.exitCode}`)
	}
	const seen = new Map<string, readonly string[]>()
	for (const rawLine of input.oracleStdout.split(/\r?\n/)) {
		if (rawLine.trim().length === 0) continue
		if (ALM05_D_ALLOWED_NON_ROW_LINES.some((pattern) => pattern.test(rawLine))) continue
		const cells = rawLine.split("\t")
		const name = cells[0]!
		if (cells.length < 2) {
			// a bare line: either a row-shaped incomplete row, or unrecognized data
			if (D_SUBKEY_SET.has(name)) reasons.push(`oracle_malformed_row:${name}`)
			else reasons.push(`oracle_unrecognized_line:${rawLine.slice(0, 64)}`)
			continue
		}
		if (!D_SUBKEY_SET.has(name)) {
			reasons.push(`oracle_foreign_row:${name}`)
			continue
		}
		if (seen.has(name)) {
			reasons.push(`oracle_duplicate_subkey:${name}`)
			continue
		}
		const fields = cells.slice(1)
		if (fields.length !== ALM05_D_COLUMNS.length) {
			reasons.push(`oracle_malformed_row:${name}`)
			continue
		}
		if (fields.some((field) => field.length === 0 || field !== field.trim())) {
			reasons.push(`oracle_malformed_row:${name}`)
			continue
		}
		seen.set(name, fields)
	}
	for (const subkey of ALM05_D_SUBKEYS) {
		if (!seen.has(subkey)) reasons.push(`oracle_missing_subkey:${subkey}`)
	}
	const rows: Alm05CollectedRow[] = []
	for (const subkey of ALM05_D_SUBKEYS) {
		const fields = seen.get(subkey)
		if (fields === undefined) continue
		const facts: Record<string, string> = {}
		for (let i = 0; i < ALM05_D_COLUMNS.length; i++) {
			facts[ALM05_D_COLUMNS[i]!] = fields[i]!
		}
		rows.push({
			arm: "D",
			key: ALM05_D_SUBKEY_TO_QKEY[subkey],
			sourceDigest: input.sourceDigest,
			facts,
			metadata: { subkey },
		})
	}
	return { rows, reasons }
}

/**
 * Extract the closed refusal-reason vocabulary INDEPENDENTLY from the Elm
 * authority source text (`refusalReasonTag` case arms). Pure text parse: the
 * Elm kernel stays the authority; nothing is imported from the oracle.
 */
export function extractAlm05ElmRefusalReasonTags(elmSource: string): readonly string[] {
	const lines = elmSource.split(/\r?\n/)
	const start = lines.findIndex((line) => /^refusalReasonTag\s*:/.test(line))
	if (start < 0) return []
	const tags: string[] = []
	let collecting = false
	for (let i = start + 1; i < lines.length; i++) {
		const line = lines[i]!
		const indented = line.length > 0 && /^\s/.test(line)
		if (!collecting) {
			// The declaration is followed by the definition line(s) at column 0;
			// the case block that carries the tags is the first INDENTED block.
			if (!indented) continue
			collecting = true
		}
		if (line.length > 0 && /^\S/.test(line)) break
		for (const match of line.matchAll(/"([a-z][a-z0-9_]*)"/g)) tags.push(match[1]!)
	}
	return [...new Set(tags)]
}

/** Extract the production TS closed projection from its source text. */
export function extractAlm05TsHostPolicyRefusalReasons(sourceText: string): readonly string[] {
	const start = sourceText.indexOf("export const HOST_POLICY_REFUSAL_REASONS = [")
	if (start < 0) return []
	const end = sourceText.indexOf("] as const", start)
	if (end < 0) return []
	const block = sourceText.slice(start, end)
	const tags: string[] = []
	for (const match of block.matchAll(/"([a-z][a-z0-9_]*)"/g)) tags.push(match[1]!)
	return [...new Set(tags)]
}

/**
 * E collector — the Elm vocabulary vs the production TS projection, compared
 * BOTH WAYS. Emits the single E row for Q05.
 */
export function collectAlm05ECorrespondence(input: {
	readonly elmSource: string
	readonly tsPolicySource: string
	readonly sourceDigest: string
}): Alm05CollectionResult {
	const reasons: string[] = []
	const elmTags = extractAlm05ElmRefusalReasonTags(input.elmSource)
	const tsTags = extractAlm05TsHostPolicyRefusalReasons(input.tsPolicySource)
	if (elmTags.length === 0) reasons.push("elm_vocabulary_missing")
	if (tsTags.length === 0) reasons.push("ts_vocabulary_missing")
	const elmSet = new Set(elmTags)
	const tsSet = new Set(tsTags)
	let equal = elmTags.length > 0 && tsTags.length > 0
	for (const tag of elmSet) {
		if (!tsSet.has(tag)) {
			equal = false
			reasons.push(`vocabulary_missing_in_ts:${tag}`)
		}
	}
	for (const tag of tsSet) {
		if (!elmSet.has(tag)) {
			equal = false
			reasons.push(`vocabulary_missing_in_elm:${tag}`)
		}
	}

	// ---- MEASURED RUNTIME PROJECTION FACTS ---------------------------------
	// C11/W2a: drive the REAL closed helpers on a KNOWN and an UNKNOWN reason.
	const knownReason = "authority_not_established"
	const unknownReason = "unknown_reason"
	const knownAdmitted = alm05IsHostPolicyRefusalReason(knownReason)
	const unknownAdmitted = alm05IsHostPolicyRefusalReason(unknownReason)
	let everyElmTagAdmitted = elmTags.length > 0
	for (const tag of elmTags) {
		if (!alm05IsHostPolicyRefusalReason(tag)) everyElmTagAdmitted = false
	}
	const projected = alm05CreatePolicyRefusal(knownReason)
	if (projected === undefined) reasons.push("runtime_projection_absent")
	// decodePolicyRefusal takes a CANDIDATE VALUE (an object), not a serialized
	// string - passing a string would make every decode fail for the wrong
	// reason and turn both facts below into measurement artifacts.
	const executedTrue = alm05DecodePolicyRefusal({ ...(projected ?? {}), executed: true })
	const roundTrip = projected !== undefined && alm05DecodePolicyRefusal(projected) !== undefined

	return {
		rows: [
			{
				arm: "E",
				key: "Q05",
				sourceDigest: input.sourceDigest,
				facts: {
					vocabularyEqual: equal ? "true" : "false",
					elmTagCount: String(elmTags.length),
					knownReasonAdmitted: knownAdmitted ? "true" : "false",
					unknownReasonAdmitted: unknownAdmitted ? "true" : "false",
					everyElmTagAdmitted: everyElmTagAdmitted ? "true" : "false",
					projectedStatus: projected?.status ?? "absent",
					projectedExecuted:
						projected?.executed === undefined ? "absent" : String(projected.executed),
					projectedRecovery: projected?.recovery ?? "absent",
					roundTripDecoded: roundTrip ? "true" : "false",
					executedTrueRejected: executedTrue === undefined ? "true" : "false",
				},
			},
		],
		reasons,
	}
}

/**
 * R/T collector — ingest OBSERVED receiving / conservation facts (produced by
 * the real witnesses) and verify their PRODUCER provenance against the frozen
 * run binding.
 *
 * C9/R1: the collector NEVER mints or re-binds provenance. Each observation
 * must carry the source digest the producer actually observed and the actual
 * run identity; a missing, stale (different producer digest), wrong-run,
 * witness-less, occurrence-less, duplicate or malformed observation is a
 * rejection reason and produces NO row.
 */
export function collectAlm05ObservedRows(input: {
	readonly observations: readonly Alm05CorrespondenceObservation[]
	readonly expected: Alm05ObservationRunBinding
}): Alm05CollectionResult {
	const reasons: string[] = []
	const rows: Alm05CollectedRow[] = []
	const seen = new Set<string>()
	if (!SOURCE_DIGEST_PATTERN.test(input.expected.sourceDigest)) {
		reasons.push("invalid_expected_source_digest")
	}
	if (typeof input.expected.runId !== "string" || input.expected.runId.length === 0) {
		reasons.push("invalid_expected_run_id")
	}
	for (const obs of input.observations) {
		if (obs === null || typeof obs !== "object") {
			reasons.push("observation_not_object")
			continue
		}
		if (obs.arm !== "R" && obs.arm !== "T") {
			reasons.push(`invalid_arm:${String((obs as { arm?: unknown }).arm)}`)
			continue
		}
		if (typeof obs.key !== "string" || obs.key.length === 0) {
			reasons.push("invalid_key")
			continue
		}
		const cell = `${obs.arm}:${obs.key}`
		if (seen.has(cell)) {
			reasons.push(`duplicate_observation:${cell}`)
			continue
		}
		const provenance = (obs as { provenance?: unknown }).provenance
		if (provenance === undefined || provenance === null || typeof provenance !== "object") {
			reasons.push(`observation_missing_provenance:${cell}`)
			continue
		}
		const p = provenance as Partial<Alm05ObservationProvenance>
		if (typeof p.sourceDigest !== "string" || !SOURCE_DIGEST_PATTERN.test(p.sourceDigest)) {
			reasons.push(`observation_malformed_provenance:${cell}`)
			continue
		}
		if (p.sourceDigest !== input.expected.sourceDigest) {
			reasons.push(`observation_stale_provenance:${cell}:${p.sourceDigest}`)
			continue
		}
		if (typeof p.runId !== "string" || p.runId.length === 0) {
			reasons.push(`observation_missing_run:${cell}`)
			continue
		}
		if (p.runId !== input.expected.runId) {
			reasons.push(`observation_wrong_run:${cell}:${p.runId}`)
			continue
		}
		if (typeof p.witnessId !== "string" || p.witnessId.length === 0) {
			reasons.push(`observation_missing_witness:${cell}`)
			continue
		}
		if (typeof p.occurrence !== "string" || p.occurrence.length === 0) {
			reasons.push(`observation_missing_occurrence:${cell}`)
			continue
		}
		const facts: Record<string, string> = {}
		for (const [name, value] of Object.entries(obs.facts ?? {})) {
			if (typeof value !== "string") {
				reasons.push(`non_string_fact:${cell}:${name}`)
				continue
			}
			facts[name] = value
		}
		seen.add(cell)
		rows.push({
			arm: obs.arm,
			key: obs.key,
			// the ORIGINAL producer digest is preserved verbatim
			sourceDigest: p.sourceDigest,
			facts,
			metadata: {
				...(obs.metadata ?? {}),
				runId: p.runId,
				witnessId: p.witnessId,
				occurrence: p.occurrence,
			},
		})
	}
	return { rows, reasons }
}
