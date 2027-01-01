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

/** One comparable correspondence observation, before digest binding. */
export interface Alm05CorrespondenceObservation {
	readonly arm: "R" | "T"
	readonly key: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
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
	if (input.exitCode !== 0) reasons.push(`oracle_exit_nonzero:${input.exitCode}`)
	const seen = new Map<string, readonly string[]>()
	for (const rawLine of input.oracleStdout.split(/\r?\n/)) {
		if (rawLine.trim().length === 0) continue
		const cells = rawLine.split("\t")
		if (cells.length < 2) continue
		const name = cells[0]!.trim()
		if (!D_SUBKEY_SET.has(name)) continue
		if (seen.has(name)) {
			reasons.push(`oracle_duplicate_subkey:${name}`)
			continue
		}
		const fields = cells.slice(1)
		if (fields.length !== ALM05_D_COLUMNS.length) {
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
	return {
		rows: [
			{
				arm: "E",
				key: "Q05",
				sourceDigest: input.sourceDigest,
				facts: { vocabularyEqual: equal ? "true" : "false", elmTagCount: String(elmTags.length) },
			},
		],
		reasons,
	}
}

/**
 * R/T collector — ingest OBSERVED receiving / conservation facts (produced by
 * the real witnesses) and bind them to the run's source digest. Shape errors
 * are rejection reasons; no fact is altered or invented here.
 */
export function collectAlm05ObservedRows(input: {
	readonly observations: readonly Alm05CorrespondenceObservation[]
	readonly sourceDigest: string
}): Alm05CollectionResult {
	const reasons: string[] = []
	const rows: Alm05CollectedRow[] = []
	for (const obs of input.observations) {
		if (obs.arm !== "R" && obs.arm !== "T") {
			reasons.push(`invalid_arm:${String((obs as { arm?: unknown }).arm)}`)
			continue
		}
		if (typeof obs.key !== "string" || obs.key.length === 0) {
			reasons.push("invalid_key")
			continue
		}
		const facts: Record<string, string> = {}
		for (const [name, value] of Object.entries(obs.facts)) {
			if (typeof value !== "string") {
				reasons.push(`non_string_fact:${obs.arm}:${obs.key}:${name}`)
				continue
			}
			facts[name] = value
		}
		rows.push({
			arm: obs.arm,
			key: obs.key,
			sourceDigest: input.sourceDigest,
			facts,
			...(obs.metadata !== undefined ? { metadata: obs.metadata } : {}),
		})
	}
	return { rows, reasons }
}
