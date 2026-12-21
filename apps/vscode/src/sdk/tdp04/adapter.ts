/**
 * ACT-CLINEMM-TDP-04-UI — ONE shared record-selection / provenance adapter.
 *
 * The qualified TDP-04 profiler is a pure library:
 *
 *   readIncidentInput  ->  record selection  ->  Provenance  ->  profileRecord
 *
 * The offline CLI (`scripts/tdp04/cli.ts`) used to own the record-selection
 * and provenance assembly inline. The operator-facing host action needs the
 * SAME steps, so the mechanical code was extracted HERE — unchanged — and
 * both consumers call it:
 *
 *   - `scripts/tdp04/cli.ts`               (offline developer entrypoint)
 *   - `apps/vscode/src/sdk/tdp04/operator-analysis.ts` (native host action)
 *
 * This is a MECHANICAL extraction only: every reason code, every digest input
 * and every provenance field is byte-identical to the pre-extraction CLI. No
 * parser, metric or join is duplicated or strengthened.
 */

import type { Provenance } from "./profile"
import type { ReadResult } from "./reader"

/**
 * The bounded capture lineage read from ONE allocation record.
 *
 * Only identity-shaped fields are projected: nothing here can carry a task
 * body, a prompt or a message. `null` means the field is absent from the
 * record (never fabricated).
 */
export interface CaptureLineage {
	readonly capturedAt: string | null
	readonly scope: {
		readonly sessionId: string | null
		readonly taskId: string | null
		readonly observationEpoch: string | null
	}
	readonly captureOrigin: string | null
	readonly ledgerRevision: number | null
}

/**
 * Project the bounded capture lineage out of one allocation record.
 *
 * Extracted verbatim from the qualified CLI: identical field reads, identical
 * null handling.
 */
export function lineageFromRecord(record: Record<string, unknown>): CaptureLineage {
	const identity = record.identity
	const scope: { sessionId: string | null; taskId: string | null; observationEpoch: string | null } = {
		sessionId: null,
		taskId: null,
		observationEpoch: null,
	}
	if (identity !== null && typeof identity === "object") {
		const id = identity as Record<string, unknown>
		if (typeof id.sessionId === "string") scope.sessionId = id.sessionId
		if (typeof id.taskId === "string") scope.taskId = id.taskId
	}
	const timeline = record.evolutionTimeline
	if (timeline !== null && typeof timeline === "object") {
		const s = (timeline as Record<string, unknown>).scope
		if (s !== null && typeof s === "object" && typeof (s as Record<string, unknown>).observationEpoch === "string") {
			scope.observationEpoch = (s as Record<string, unknown>).observationEpoch as string
		}
	}
	const committed = record.committed
	const ledgerRevision =
		committed !== null && typeof committed === "object"
			? (((committed as Record<string, unknown>).ledgerRevision as number | undefined) ?? null)
			: null
	const econ = record.attemptEconomics
	const capture =
		econ !== null && typeof econ === "object"
			? ((econ as Record<string, unknown>).capture as Record<string, unknown> | undefined)
			: undefined
	const captureOrigin = capture && typeof capture.origin === "string" ? capture.origin : null
	const capturedAt = typeof record.capturedAt === "string" ? record.capturedAt : null
	return { capturedAt, scope, captureOrigin, ledgerRevision: typeof ledgerRevision === "number" ? ledgerRevision : null }
}

/** The result of resolving WHICH record of a bounded read is the subject. */
export type RecordSelection =
	| { readonly ok: true; readonly index: number }
	| { readonly ok: false; readonly status: string; readonly reason: string }

/**
 * Resolve the record ordinal from a bounded read.
 *
 * EXACT pre-extraction CLI semantics:
 *
 *   - an empty member              -> input_parse_failed / no_records_in_member
 *   - an explicit ordinal in range -> that ordinal
 *   - an explicit ordinal out of range -> cli_argument_error / record_index_out_of_range
 *   - exactly ONE record           -> ordinal 0
 *   - several records, no ordinal  -> ambiguous_record_selection /
 *                                     multiple_records_require_record_index
 *
 * The profiler NEVER silently selects the newest or the "active" record.
 */
export function resolveRecordIndex(result: ReadResult, explicitIndex: number | null): RecordSelection {
	if (result.records.length === 0) {
		return { ok: false, status: "input_parse_failed", reason: "no_records_in_member" }
	}
	if (explicitIndex !== null) {
		if (!Number.isInteger(explicitIndex) || explicitIndex < 0 || explicitIndex >= result.records.length) {
			return { ok: false, status: "cli_argument_error", reason: "record_index_out_of_range" }
		}
		return { ok: true, index: explicitIndex }
	}
	if (result.records.length === 1) {
		return { ok: true, index: 0 }
	}
	return { ok: false, status: "ambiguous_record_selection", reason: "multiple_records_require_record_index" }
}

/**
 * Assemble the Provenance for ONE record of a bounded read.
 *
 * Extracted verbatim from the qualified CLI: the member/record digests are
 * the ones the reader computed over the exact read bytes, and `recordIndex` /
 * `recordCount` are the caller's explicit ordinal and the member's actual
 * record count.
 */
export function assembleProvenance(result: ReadResult, index: number): Provenance {
	const record = result.records[index]
	const lineage = lineageFromRecord(record)
	return {
		inputType: result.inputType ?? "jsonl",
		memberName: result.memberName,
		memberBytes: result.memberBytes,
		memberSha256: result.memberSha256,
		recordIndex: index,
		recordCount: result.records.length,
		recordSha256: result.recordSha256[index] ?? null,
		capturedAt: lineage.capturedAt,
		scope: lineage.scope,
		captureOrigin: lineage.captureOrigin,
		ledgerRevision: lineage.ledgerRevision,
	}
}
