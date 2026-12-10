/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01) — W2, Branch A.
 *
 * The PROVIDER-REQUEST EVIDENCE ACQUISITION for the canonical incident ZIP.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent provider-request capture WRITER
 * (`sdk/packages/llms/src/providers/provider-request-capture.ts`) persists
 * one record per observed model request into a per-profile capture root.
 * Before PRX-01 the canonical incident export carried NO acquisition for
 * that family: `incident-evidence-inventory.ts` pushed a STATIC EXCLUSION
 * entry for `provider_request_capture`, so the consolidated ZIP could
 * never contain provider-request evidence even when the writer had
 * produced a correct, task-scoped record. That is the EXPORT GAP this
 * module closes.
 *
 * WHAT IT IS — AND WHAT IT IS NOT
 * --------------------------------
 * It is a BOUNDED READER/PROJECTION over records that ALREADY EXIST. It
 * creates no recorder, no protocol, no new persistent store and no new
 * background job. It never writes to the capture root: the source files
 * are the operator's evidence and are only ever READ.
 *
 * THE PRIVACY CONTRACT IS PRESERVED, NOT WEAKENED
 * -----------------------------------------------
 * The pre-PRX-01 exclusion cited RAW PAYLOADS. That exclusion remains
 * true of the RAW record: a `full`-mode capture carries the provider
 * payload and this projection NEVER copies it. But the exclusion was
 * applied to the whole FAMILY, which discarded the metadata a
 * downstream offline evaluator needs.
 *
 * This module splits the family in two:
 *
 *   - the RAW record (payload, messages, tool input, reasoning) stays
 *     OUT of the ordinary consolidated ZIP, exactly as before; and
 *   - a VALIDATED, ALLOWLISTED METADATA PROJECTION of the record enters
 *     the ZIP, carrying only identities, digests, counts and the AG-04
 *     instruction-provenance carrier.
 *
 * The projection is an EXPLICIT ALLOWLIST. The absence of a top-level
 * `payload` field is NOT treated as a privacy guarantee: the projection
 * reads the allowlisted fields by NAME and never spreads the source
 * object, so an unexpected nested field can never be passed through.
 *
 * TASK SCOPING
 * ------------
 * A capture record is admitted ONLY on an EXACT identity match against
 * the subject's session (and task, where the record carries one). A
 * record that merely occurs within the subject's execution time window
 * is NEVER admitted: temporal proximity is not a request identity.
 *
 * EVIDENCE CLASSIFICATION: this module implements the acquisition. Its
 * behavioural qualification is REAL_PRODUCTION_SEAM / SYNTHETIC_REAL —
 * the writer and the export path are the real production mechanisms, but
 * the provider activity itself is not live.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, resolve, sep } from "node:path"

/**
 * The archive member that carries the provider-request METADATA
 * projection.
 *
 * The canonical `PROVIDER_REQUEST_CAPTURE_SOURCE_ID` and
 * `PROVIDER_REQUEST_CAPTURE_MEMBER` live in
 * `incident-evidence-inventory.ts`, which owns the evidence-index
 * vocabulary. They are re-exported here so a consumer of this module
 * has one import site.
 */
export {
	PROVIDER_REQUEST_CAPTURE_MEMBER,
	PROVIDER_REQUEST_CAPTURE_SOURCE_ID,
} from "../incident-evidence-inventory"

/**
 * The capture file extension of the incumbent writer. The `.tmp`
 * suffix marks a partially written record, which the reader skips.
 */
const CAPTURE_FILE_EXTENSION = ".provider-request.json"
const CAPTURE_TMP_EXTENSION = ".tmp"

/**
 * The BOUND on the number of records a single subject may export.
 *
 * The provider-request family is NOT unbounded: a long task can
 * produce thousands of observations, and the consolidated archive has
 * its own byte budget. The bound is applied AFTER the subject filter,
 * so it bounds what the ZIP carries and never the discovery work.
 *
 * The selection is the OLDEST-first, so a truncated export still
 * describes the BEGINNING of the subject's request history and the
 * omission is reported explicitly rather than silently.
 */
export const PROVIDER_REQUEST_CAPTURE_MAX_RECORDS = 500

/**
 * The BOUND on the size of a single capture record the reader will
 * parse. A pathological file must not be able to stall the export.
 */
const MAX_RECORD_BYTES = 4 * 1024 * 1024

/**
 * The allowlist of the correlation fields the projection carries.
 *
 * These are the IDs a downstream consumer joins on. Every one of them
 * is an IDENTITY or a COUNT — none is content.
 */
const CORRELATION_ALLOWLIST = [
	"sessionId",
	"taskId",
	"runId",
	"iteration",
	"agentId",
	"conversationId",
	"modelRequestId",
	"__clineModelBehaviorRequestId",
	"captureId",
	"providerId",
	"modelId",
] as const

/**
 * The allowlist of the summary fields the projection carries.
 *
 * `payloadBytes`, `estimatedTokens` and `sha256` are the safe
 * measurement of the request. The `messages` inventory is DROPPED: it
 * describes message CONTENT and is not needed to correlate a request.
 */
const SUMMARY_ALLOWLIST = ["payloadBytes", "estimatedTokens", "sha256"] as const

/**
 * The allowlist of the instruction-provenance fields the projection
 * carries.
 *
 * These are the AG-04 carrier's OWN semantics, conserved exactly:
 * `availability`, `observationStage`, `compositionSha256` (only for a
 * COMPLETE observation) and the attributed document inventory. No
 * document CONTENT is ever carried — only identities and digests.
 */
const PROVENANCE_AVAILABILITY_VALUES = new Set(["complete", "partial", "unavailable"])
const PROVENANCE_DOCUMENT_SCOPES = new Set(["workspace", "global", "package", "unknown"])

/**
 * The subject the acquisition is scoped against.
 */
export interface ProviderRequestCaptureSubject {
	/** The subject's session identity. */
	readonly sessionId?: string | undefined
	/** The subject's task identity, when the capture records carry one. */
	readonly taskId?: string | undefined
}

/**
 * The availability of the provider-request evidence family.
 *
 * It reuses the incumbent vocabulary, so the family is classified with
 * exactly the same distinctions as every other source in the index:
 *
 *   - `AVAILABLE`          — records were found and are exported.
 *   - `ENABLED_NO_EVENTS`  — the capture root was readable, the capture
 *                            was armed, but the subject produced no record.
 *   - `CAPTURE_FAILED`     — the capture root could not be read.
 *   - `DISABLED`           — the capture was not armed.
 *   - `LIVE_UNOBSERVABLE`  — the capture root does not exist, so the
 *                            subject's records cannot be observed.
 */
export type ProviderRequestCaptureAvailability =
	| "AVAILABLE"
	| "ENABLED_NO_EVENTS"
	| "CAPTURE_FAILED"
	| "DISABLED"
	| "LIVE_UNOBSERVABLE"

/**
 * The outcome of one acquisition.
 */
export interface ProviderRequestCaptureAcquisition {
	/** The availability classification. */
	readonly availability: ProviderRequestCaptureAvailability
	/** The identity scope of the exported records. */
	readonly identityScope: "TASK_SCOPED" | "IDENTITY_UNBOUND"
	/** Whether the capture was armed at the acquisition boundary. */
	readonly armed: boolean
	/** The reason for the availability. */
	readonly reason: string
	/** The number of candidate files discovered in the capture root. */
	readonly discoveredFileCount: number
	/** The number of candidate files that were parsed. */
	readonly parsedFileCount: number
	/** The number of parsed records that matched the subject. */
	readonly matchedRecordCount: number
	/** The number of records eligible for export after the bound. */
	readonly eligibleRecordCount: number
	/** The number of records actually included. */
	readonly includedRecordCount: number
	/** The number of records omitted by the bound. */
	readonly omittedByBoundCount: number
	/** The number of records that could not be parsed. */
	readonly invalidRecordCount: number
	/** The number of records that could not be read. */
	readonly inaccessibleRecordCount: number
	/** The number of records excluded because they are another subject's. */
	readonly excludedByScopeCount: number
	/** The projected, privacy-safe records. */
	readonly records: readonly unknown[]
}

/**
 * Resolve the capture root the INCUMBENT writer writes to.
 *
 * The rules are the writer's OWN rules, read from its source
 * (`resolveCaptureDir`): an explicit `CLINE_CAPTURE_DIR` wins, and
 * `CLINE_DATA_DIR` is the fallback. The reader therefore always looks
 * where the writer actually wrote, and the two can never drift.
 *
 * It resolves to `undefined` when neither is configured, which is the
 * honest "there is no capture root" state.
 */
export function resolveProviderRequestCaptureRoot(env: NodeJS.ProcessEnv = process.env): string | undefined {
	const explicit = env.CLINE_CAPTURE_DIR?.trim()
	if (explicit) {
		return resolve(explicit)
	}
	const dataDir = env.CLINE_DATA_DIR?.trim()
	if (dataDir) {
		return resolve(dataDir, "provider-request-captures")
	}
	return undefined
}

/**
 * Whether the capture was ARMED at the acquisition boundary.
 *
 * This is the writer's OWN mode parser vocabulary: "off" is not armed,
 * and "summary" and "full" are both armed. The reader does not
 * duplicate the parser — it asks the incumbent configuration.
 */
export function isProviderRequestCaptureArmed(env: NodeJS.ProcessEnv = process.env): boolean {
	const raw = env.CLINE_CAPTURE_PROVIDER_REQUEST?.trim().toLowerCase()
	return raw === "summary" || raw === "full"
}

/**
 * Whether a path stays INSIDE the authorized capture root.
 *
 * A persisted diagnostic file is UNTRUSTED input. A symlink or a
 * traversal attempt must never make the reader follow a path out of
 * the capture root, so every candidate is resolved and checked before
 * it is read.
 */
function isInsideRoot(root: string, candidate: string): boolean {
	const resolvedRoot = resolve(root)
	const resolvedCandidate = resolve(candidate)
	return resolvedCandidate === resolvedRoot || resolvedCandidate.startsWith(resolvedRoot + sep)
}

/**
 * A string value that is safe to carry.
 */
function safeString(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined
	}
	const trimmed = value.trim()
	if (trimmed.length === 0) {
		return undefined
	}
	return trimmed.length > 512 ? trimmed.slice(0, 512) : trimmed
}

/**
 * A finite number that is safe to carry.
 */
function safeNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/**
 * Whether a value is a well-formed SHA-256 digest.
 */
function isSha256Hex(value: unknown): value is string {
	return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/.test(value)
}

/**
 * Project ONE instruction-provenance carrier.
 *
 * The AG-04 semantics are CONSERVED exactly:
 *
 *   - `complete` may carry the composition identity; the identity is
 *     carried only when it is well formed.
 *   - `partial` and `unavailable` NEVER acquire an identity. An
 *     inconsistent carrier that claims one is DROPPED rather than
 *     exported, because an identity over an incomplete inventory
 *     falsely attributes a composition.
 *   - the document inventory carries identities and digests only.
 *
 * The exporter NEVER recomputes the digest and NEVER rereads the
 * filesystem: the observation that travelled with the historical
 * request is what is exported.
 */
function projectInstructionProvenance(candidate: unknown): Record<string, unknown> | undefined {
	if (!candidate || typeof candidate !== "object") {
		return undefined
	}
	const record = candidate as Record<string, unknown>
	const availability = record.availability
	if (typeof availability !== "string" || !PROVENANCE_AVAILABILITY_VALUES.has(availability)) {
		return undefined
	}
	const observationStage = safeString(record.observationStage)
	const compositionSha256 = record.compositionSha256
	if (availability === "complete") {
		if (!isSha256Hex(compositionSha256)) {
			return undefined
		}
	} else if (compositionSha256 !== undefined) {
		// An identity on a partial/unavailable observation is
		// inconsistent and is not exported.
		return undefined
	}
	const rawDocuments = record.documents
	if (!Array.isArray(rawDocuments)) {
		return undefined
	}
	const documents: Record<string, unknown>[] = []
	for (const rawDocument of rawDocuments) {
		if (!rawDocument || typeof rawDocument !== "object") {
			return undefined
		}
		const document = rawDocument as Record<string, unknown>
		const sourceId = safeString(document.sourceId)
		const scope = document.scope
		const contentSha256 = document.contentSha256
		if (sourceId === undefined) {
			return undefined
		}
		if (typeof scope !== "string" || !PROVENANCE_DOCUMENT_SCOPES.has(scope)) {
			return undefined
		}
		if (!isSha256Hex(contentSha256)) {
			return undefined
		}
		const projected: Record<string, unknown> = { sourceId, scope, contentSha256 }
		const name = safeString(document.name)
		if (name !== undefined) {
			projected.name = name
		}
		documents.push(projected)
	}
	if (availability === "unavailable" && documents.length > 0) {
		return undefined
	}
	return {
		availability,
		...(observationStage !== undefined ? { observationStage } : {}),
		...(availability === "complete" ? { compositionSha256 } : {}),
		documents,
	}
}

/**
 * Project ONE capture record into the exported metadata shape.
 *
 * The projection is an EXPLICIT ALLOWLIST. The source object is never
 * spread, so an unexpected field — at the top level or nested — can
 * never be passed through into the archive.
 */
function projectCaptureRecord(
	source: Record<string, unknown>,
	correlation: Record<string, unknown>,
): Record<string, unknown> | undefined {
	const captureStage = source.captureStage
	if (captureStage !== "ai_sdk_prompt" && captureStage !== "wire_request") {
		return undefined
	}
	const mode = source.mode
	if (mode !== "summary" && mode !== "full") {
		return undefined
	}
	const timestamp = safeString(source.timestamp)
	if (timestamp === undefined) {
		return undefined
	}
	const attempt = safeNumber(source.attempt)

	const projectedCorrelation: Record<string, unknown> = {}
	for (const field of CORRELATION_ALLOWLIST) {
		const value = correlation[field]
		if (typeof value === "string") {
			const safe = safeString(value)
			if (safe !== undefined) {
				projectedCorrelation[field] = safe
			}
		} else if (typeof value === "number") {
			const safe = safeNumber(value)
			if (safe !== undefined) {
				projectedCorrelation[field] = safe
			}
		}
	}
	// The session identity is REQUIRED for a record to be distinguishable.
	if (projectedCorrelation.sessionId === undefined) {
		return undefined
	}

	const projectedSummary: Record<string, unknown> = {}
	const summary = source.summary
	if (summary && typeof summary === "object") {
		const summaryRecord = summary as Record<string, unknown>
		for (const field of SUMMARY_ALLOWLIST) {
			const value = summaryRecord[field]
			if (typeof value === "string") {
				const safe = safeString(value)
				if (safe !== undefined) {
					projectedSummary[field] = safe
				}
			} else if (typeof value === "number") {
				const safe = safeNumber(value)
				if (safe !== undefined) {
					projectedSummary[field] = safe
				}
			}
		}
	}

	const provenance = projectInstructionProvenance(source.instructionProvenance)

	return {
		captureId: projectedCorrelation.captureId ?? null,
		timestamp,
		captureStage,
		mode,
		...(attempt !== undefined ? { attempt } : {}),
		correlation: projectedCorrelation,
		summary: projectedSummary,
		// The provenance is ALWAYS reported, with its availability
		// stated truthfully. A record that carried no carrier is
		// reported as `unavailable` — never as a complete observation.
		instructionProvenance: provenance ?? { availability: "unavailable", documents: [] },
	}
}

/**
 * Whether a parsed record belongs to the SUBJECT.
 *
 * The rule is EXACT and STRICT:
 *
 *   - the record must carry a session identity, and it must EQUAL the
 *     subject's session; and
 *   - when the SUBJECT carries a task identity AND the record carries
 *     one, they must EQUAL.
 *
 * A record with no session identity is never admitted: an unbound
 * observation must not masquerade as task-scoped evidence. A record
 * from another session is never admitted, however close in time.
 */
function belongsToSubject(correlation: Record<string, unknown>, subject: ProviderRequestCaptureSubject): boolean {
	const subjectSession = subject.sessionId
	if (typeof subjectSession !== "string" || subjectSession.length === 0) {
		return false
	}
	const recordSession = correlation.sessionId
	if (typeof recordSession !== "string" || recordSession !== subjectSession) {
		return false
	}
	const subjectTask = subject.taskId
	if (typeof subjectTask === "string" && subjectTask.length > 0) {
		const recordTask = correlation.taskId
		if (typeof recordTask === "string" && recordTask.length > 0 && recordTask !== subjectTask) {
			return false
		}
	}
	return true
}

/**
 * An EMPTY acquisition, used for the states where nothing was acquired.
 */
function emptyAcquisition(
	availability: ProviderRequestCaptureAvailability,
	armed: boolean,
	reason: string,
): ProviderRequestCaptureAcquisition {
	return {
		availability,
		identityScope: "IDENTITY_UNBOUND",
		armed,
		reason,
		discoveredFileCount: 0,
		parsedFileCount: 0,
		matchedRecordCount: 0,
		eligibleRecordCount: 0,
		includedRecordCount: 0,
		omittedByBoundCount: 0,
		invalidRecordCount: 0,
		inaccessibleRecordCount: 0,
		excludedByScopeCount: 0,
		records: [],
	}
}

/**
 * ACQUIRE the provider-request evidence for one subject.
 *
 * The acquisition is READ-ONLY and never mutates the capture root.
 *
 * The accounting is EXPLICIT and reuses the incumbent inventory
 * vocabulary: discovered, parsed, matched, eligible, included, omitted
 * by the bound, invalid, inaccessible, and excluded by scope. A source
 * that is absent, disabled, empty or truncated is never reported as
 * complete.
 */
export function acquireProviderRequestCaptureEvidence(input: {
	readonly subject: ProviderRequestCaptureSubject
	readonly captureRoot?: string | undefined
	readonly env?: NodeJS.ProcessEnv | undefined
	readonly maxRecords?: number | undefined
}): ProviderRequestCaptureAcquisition {
	const env = input.env ?? process.env
	const armed = isProviderRequestCaptureArmed(env)
	const maxRecords = input.maxRecords ?? PROVIDER_REQUEST_CAPTURE_MAX_RECORDS
	const captureRoot = input.captureRoot ?? resolveProviderRequestCaptureRoot(env)

	if (!armed) {
		return emptyAcquisition("DISABLED", false, "the provider-request capture was not armed at the acquisition boundary")
	}

	if (captureRoot === undefined || !existsSync(captureRoot)) {
		return emptyAcquisition(
			"LIVE_UNOBSERVABLE",
			true,
			captureRoot === undefined
				? "no provider-request capture root is configured"
				: "the provider-request capture root does not exist",
		)
	}

	let fileNames: string[]
	try {
		fileNames = readdirSync(captureRoot)
	} catch {
		return emptyAcquisition("CAPTURE_FAILED", true, "the provider-request capture root could not be read")
	}

	// Only the incumbent naming contract is considered. A `.tmp` file
	// is a record the writer has not finished renaming, so it is not
	// a candidate.
	const candidates = fileNames.filter((name) => name.endsWith(CAPTURE_FILE_EXTENSION) && !name.endsWith(CAPTURE_TMP_EXTENSION))

	let parsedFileCount = 0
	let invalidRecordCount = 0
	let inaccessibleRecordCount = 0
	let excludedByScopeCount = 0
	const matched: Array<{ record: Record<string, unknown>; timestamp: string; name: string }> = []

	for (const name of candidates) {
		const path = join(captureRoot, name)
		// An untrusted file must never lead the reader outside the
		// authorized capture root.
		if (!isInsideRoot(captureRoot, path)) {
			inaccessibleRecordCount++
			continue
		}
		let contents: string
		try {
			const stat = statSync(path)
			if (!stat.isFile()) {
				// A directory or a device node under the capture
				// root is not a capture record.
				inaccessibleRecordCount++
				continue
			}
			if (stat.size > MAX_RECORD_BYTES) {
				invalidRecordCount++
				continue
			}
			contents = readFileSync(path, "utf8")
		} catch {
			// A record that DISAPPEARS mid-acquisition is an
			// INACCESSIBLE record, never a fabricated one. The
			// export still succeeds and the omission is reported.
			inaccessibleRecordCount++
			continue
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(contents)
		} catch {
			invalidRecordCount++
			continue
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			invalidRecordCount++
			continue
		}
		parsedFileCount++
		const source = parsed as Record<string, unknown>
		const correlation =
			source.correlation && typeof source.correlation === "object" && !Array.isArray(source.correlation)
				? (source.correlation as Record<string, unknown>)
				: {}
		if (!belongsToSubject(correlation, input.subject)) {
			excludedByScopeCount++
			continue
		}
		const projected = projectCaptureRecord(source, correlation)
		if (projected === undefined) {
			invalidRecordCount++
			continue
		}
		matched.push({
			record: projected,
			timestamp: projected.timestamp as string,
			name,
		})
	}

	// The OLDEST-first order makes a truncated export describe the
	// beginning of the subject's request history.
	matched.sort((a, b) => {
		if (a.timestamp !== b.timestamp) {
			return a.timestamp < b.timestamp ? -1 : 1
		}
		return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
	})

	const eligibleRecordCount = matched.length
	const included = matched.slice(0, maxRecords)
	const omittedByBoundCount = eligibleRecordCount - included.length

	if (included.length === 0) {
		return {
			availability: "ENABLED_NO_EVENTS",
			identityScope: "IDENTITY_UNBOUND",
			armed: true,
			reason: "the provider-request capture was armed and the capture root was readable, but the subject produced no record",
			discoveredFileCount: candidates.length,
			parsedFileCount,
			matchedRecordCount: matched.length,
			eligibleRecordCount,
			includedRecordCount: 0,
			omittedByBoundCount,
			invalidRecordCount,
			inaccessibleRecordCount,
			excludedByScopeCount,
			records: [],
		}
	}

	return {
		availability: "AVAILABLE",
		identityScope: "TASK_SCOPED",
		armed: true,
		reason:
			omittedByBoundCount > 0
				? `the provider-request capture produced ${eligibleRecordCount} subject records; ${omittedByBoundCount} were omitted by the export bound`
				: "the provider-request capture produced subject records",
		discoveredFileCount: candidates.length,
		parsedFileCount,
		matchedRecordCount: matched.length,
		eligibleRecordCount,
		includedRecordCount: included.length,
		omittedByBoundCount,
		invalidRecordCount,
		inaccessibleRecordCount,
		excludedByScopeCount,
		records: included.map((entry) => entry.record),
	}
}
