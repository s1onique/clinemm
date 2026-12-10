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

import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readdirSync, readSync } from "node:fs"
import { join, resolve, sep } from "node:path"
// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
// the CANONICAL AG-04 validation primitive. The reader REUSES it instead
// of maintaining an independent implementation of the AG-04 consistency
// rules, so the reader and the incumbent capture WRITER can never disagree
// about what a valid provenance carrier is.
import { validateInstructionProvenanceCarrier } from "@cline/shared"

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
} from "./incident-evidence-inventory"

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
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the BOUND on the number of capture CANDIDATES the acquisition will
 * synchronously open, read and parse for one subject.
 *
 * `PROVIDER_REQUEST_CAPTURE_MAX_RECORDS` bounds the ARCHIVE OUTPUT only.
 * It did NOT bound the acquisition work: the reader processed EVERY
 * candidate in the capture root.
 *
 * The measured reality on the operator's retained capture population
 * (read-only measurement against
 * `~/.vscodium-clinemm/cline-data/provider-request-captures`:
 * 20194 records, 856.7 MB, p50 34.6 KB / p99 159.3 KB per record) was
 * 4461 ms of synchronous acquisition for a subject that matched ZERO of
 * those records. The export path therefore did unbounded, purely
 * speculative I/O proportional to the WHOLE retained history.
 *
 * This bound is the SMALLEST necessary bounded acquisition mechanism. It
 * introduces no index, no database, no background service, no new capture
 * format and no retention redesign. It bounds the CANDIDATE COUNT, which
 * bounds the bytes read (each candidate is at most MAX_RECORD_BYTES).
 */
export const PROVIDER_REQUEST_CAPTURE_MAX_SCANNED_CANDIDATES = 5000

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
 *
 * PRX-01-C1: each summary field is validated by its OWN contract (the
 * digest by the digest contract, the counts by the count contract), so
 * the allowlist is no longer driven by a generic string acceptance.
 */
const SUMMARY_ALLOWLIST = ["payloadBytes", "estimatedTokens", "sha256"] as const

/**
 * The instruction-provenance fields the projection carries are the AG-04
 * carrier's OWN semantics, conserved exactly: `availability`,
 * `observationStage`, `compositionSha256` (only for a COMPLETE observation)
 * and the attributed document inventory. No document CONTENT is ever
 * carried — only identities and digests.
 *
 * PRX-01-C1: the CONSISTENCY RULES are no longer restated here. The
 * reader calls the canonical `validateInstructionProvenanceCarrier`
 * primitive, so there is exactly ONE implementation of the AG-04 rules.
 */

/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the capture STAGES the incumbent writer emits.
 *
 * This is the writer's OWN `CaptureStage` vocabulary. The reader does not
 * invent a second one: a record whose stage is not one of these is not a
 * record this writer could have produced.
 */
const CAPTURE_STAGE_VALUES = new Set(["ai_sdk_prompt", "wire_request"])

/**
 * PRX-01-C1: the capture MODES the incumbent writer emits.
 *
 * The writer's own `CaptureMode` vocabulary, minus the disabled mode: a
 * record written under a disabled capture does not exist at all.
 */
const CAPTURE_MODE_VALUES = new Set(["summary", "full"])

/**
 * PRX-01-C1: the maximum length of an identity-bearing string.
 *
 * The incumbent projection truncated an over-long identity at 512
 * characters. Truncating an IDENTITY is unsafe: two different identities
 * can share a prefix, so a truncated identity can silently collide with
 * a different one. An over-long identity is therefore OMITTED, never
 * truncated and never normalized.
 */
const MAX_IDENTITY_LENGTH = 512

/**
 * PRX-01-C1: the maximum length of a non-identity string (a display
 * name, a document name).
 *
 * A name is not an identity, so an over-long name is conservatively
 * OMITTED rather than truncated.
 */
const MAX_NAME_LENGTH = 256

/**
 * PRX-01-C1: whether a value is an absolute operator filesystem path.
 *
 * The AG-04 carrier's own design constraint is that a document identity
 * is a SCOPED RELATIVE path — "never an absolute operator filesystem
 * path", because the provenance must be portable and must not export the
 * operator's directory layout. An absolute path in a document identity is
 * therefore a contract violation, not a value to carry.
 */
function isAbsoluteFilesystemPath(value: string): boolean {
	return value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\")
}

/**
 * PRX-01-C1: whether a value is a well-formed ISO-8601 timestamp.
 *
 * The incumbent writer emits `new Date().toISOString()`. A timestamp is
 * the ORDERING key of the export, so an unparseable one is not carried:
 * it cannot order the record, and it is not silently repaired.
 */
function isIsoTimestamp(value: unknown): value is string {
	if (typeof value !== "string" || value.length === 0 || value.length > 64) {
		return false
	}
	const parsed = Date.parse(value)
	if (Number.isNaN(parsed)) {
		return false
	}
	// A well-formed ISO-8601 instant round-trips through Date.
	return new Date(parsed).toISOString() === value
}

/**
 * PRX-01-C1: a non-negative integer count.
 *
 * `payloadBytes`, `estimatedTokens` and `iteration` are COUNTS. A
 * negative, fractional or non-finite count is not a count.
 */
function isNonNegativeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0
}

/**
 * PRX-01-C1: an attempt ordinal.
 *
 * The incumbent writer numbers attempts from ONE, so a zero or negative
 * ordinal is not a writer-produced value.
 */
function isAttemptOrdinal(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 1
}

/**
 * PRX-01-C1: an identity string that can be carried SAFELY.
 *
 * An identity is carried only when it is a non-empty string of bounded
 * length that is not an absolute operator filesystem path. An identity
 * that cannot be carried safely is OMITTED — never truncated, never
 * normalized, never replaced with a placeholder that could collide
 * with a real identity.
 *
 * PRX-01-C1 (terminal inline amendment): the value is PRESERVED EXACTLY.
 *
 * The incumbent implementation TRIMMED the value and returned the TRIMMED
 * form. Trimming is a NORMALIZATION: it rewrites the identity into a
 * different string. The reader therefore NEVER rewrites an identity: it
 * either carries the value BYTE FOR BYTE, or it rejects it.
 *
 * Why this matters for the provenance carrier: the AG-04 composition
 * digest COVERS each document's rendered name
 * (`computeCompositionSha256` includes `document.name ?? ""`), and the
 * canonical validator preserves a document's name VERBATIM. A trimmed
 * name therefore produces a DIFFERENT composition identity, so retaining
 * the original `compositionSha256` alongside a rewritten name exported a
 * carrier that described an inventory it no longer matched — the
 * exported carrier was REJECTED when it was re-validated.
 *
 * A value that the canonical AG-04 rules ACCEPT — including one that bears
 * whitespace — is a VALID, digest-bearing property, so it is carried
 * EXACTLY. The reader does not normalize it and does not discard it: it
 * conserves the value, and the composition identity the carrier carries
 * stays the one the source carried.
 */
function safeIdentity(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined
	}
	if (value.length === 0 || value.length > MAX_IDENTITY_LENGTH) {
		return undefined
	}
	if (isAbsoluteFilesystemPath(value)) {
		return undefined
	}
	// The value is carried BYTE FOR BYTE. It is never trimmed, never
	// collapsed and never rewritten: a carried identity is ALWAYS the
	// exact value the source carried.
	return value
}

/**
 * PRX-01-C1: a display name that can be carried SAFELY.
 *
 * A name is not an identity, but it is still operator-authored text, so
 * the same absolute-path rule applies and an over-long name is omitted.
 *
 * PRX-01-C1 (terminal inline amendment): a name is PRESERVED EXACTLY,
 * exactly like an identity. The name is a DIGEST-BEARING property of the
 * AG-04 composition, so it is never trimmed and never rewritten: a name
 * the canonical AG-04 rules accept — including one that bears whitespace
 * — is carried BYTE FOR BYTE, and the composition identity the carrier
 * carries stays the one the source carried.
 */
function safeName(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined
	}
	if (value.length === 0 || value.length > MAX_NAME_LENGTH) {
		return undefined
	}
	if (isAbsoluteFilesystemPath(value)) {
		return undefined
	}
	// The name is carried BYTE FOR BYTE — never trimmed, never collapsed.
	return value
}

/**
 * PRX-01-C1: a document source identity that can be carried SAFELY.
 *
 * The AG-04 contract requires a SCOPED RELATIVE identity. An absolute
 * path is rejected; the identity is never rewritten into a relative one,
 * because the reader has no authoritative base to rewrite it against.
 */
function safeDocumentSourceId(value: unknown): string | undefined {
	return safeIdentity(value)
}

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
	/**
	 * PRX-01-C1: the number of capture CANDIDATES that the acquisition
	 * did NOT scan because the scan bound was reached.
	 *
	 * This is the INCOMPLETE SCANNING accounting. It is a DISTINCT fact
	 * from:
	 *
	 *   - `excludedByScopeCount` — a scanned record that belongs to
	 *     another subject;
	 *   - `omittedByBoundCount` — a scanned, matched record that the
	 *     ARCHIVE bound chose not to carry;
	 *   - `invalidRecordCount` — a scanned record that could not be
	 *     described truthfully; and
	 *   - `inaccessibleRecordCount` — a scanned candidate that could not
	 *     be read.
	 *
	 * A non-zero value means the acquisition did NOT observe the whole
	 * population, so a zero-match result must never be presented as
	 * proof that no events occurred.
	 */
	readonly unscannedCandidateCount: number
	/**
	 * PRX-01-C1 (terminal micro-amendment): the TOTAL number of capture
	 * CANDIDATES the acquisition did NOT observe.
	 *
	 * This is the single aggregate a downstream inventory needs in order to
	 * know whether the observation was COMPLETE. It sums every distinct way
	 * a candidate can go unobserved:
	 *
	 *   - `unscannedCandidateCount` — the scan bound never reached it;
	 *   - `invalidRecordCount`       — it was read but could not be
	 *     described truthfully; and
	 *   - `inaccessibleRecordCount`   — it could not be read at all.
	 *
	 * It is ZERO exactly when the acquisition observed the WHOLE
	 * population. It does NOT include `omittedByBoundCount` (a matched
	 * record the ARCHIVE bound chose not to carry): that record WAS
	 * observed, and the omission is a selection fact, not an observation
	 * gap.
	 */
	readonly unobservedCandidateCount: number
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
 *
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * this LEXICAL check is retained only as a cheap FIRST filter. It is
 * NOT sufficient on its own: a symbolic link INSIDE the root resolves
 * lexically to a path INSIDE the root while pointing at a target
 * OUTSIDE it. The load-bearing containment is established by the
 * NO-FOLLOW open and the OPENED-DESCRIPTOR validation below.
 */
function isInsideRoot(root: string, candidate: string): boolean {
	const resolvedRoot = resolve(root)
	const resolvedCandidate = resolve(candidate)
	return resolvedCandidate === resolvedRoot || resolvedCandidate.startsWith(resolvedRoot + sep)
}

/**
 * The outcome of reading ONE capture record candidate.
 */
type CaptureReadOutcome =
	| { readonly kind: "read"; readonly contents: string }
	| { readonly kind: "invalid" }
	| { readonly kind: "inaccessible" }

/**
 * The NO-FOLLOW open flags.
 *
 * `O_NOFOLLOW` makes the kernel REFUSE to open a final component that
 * is a symbolic link, so a linked candidate is never followed. It is
 * not available on every platform, so the absence of the flag is
 * detected at MODULE LOAD and the reader degrades to the
 * descriptor-identity check below.
 */
const OPEN_NO_FOLLOW = (constants as { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0

/**
 * Whether the platform supports a no-follow open.
 *
 * When it does not, the reader falls back to opening the candidate and
 * then validating the OPENED DESCRIPTOR: the descriptor's identity is
 * compared against the candidate's own identity, so a followed symlink
 * is detected and rejected even though the open itself followed it.
 */
const SUPPORTS_NO_FOLLOW_OPEN = OPEN_NO_FOLLOW !== 0

/**
 * The identity of a file, used to prove that an OPENED DESCRIPTOR
 * refers to the very file the candidate names — not to a symlink
 * target elsewhere.
 */
interface FileIdentity {
	readonly dev: number
	readonly ino: number
}

/**
 * The identity of an open descriptor.
 */
function descriptorIdentity(descriptor: number): FileIdentity | undefined {
	try {
		const stat = fstatSync(descriptor)
		return { dev: stat.dev, ino: stat.ino }
	} catch {
		return undefined
	}
}

/**
 * The identity of a path, WITHOUT following a final symlink.
 *
 * PRX-01-C1 (terminal micro-amendment): this used `statSync`, which FOLLOWS
 * a final symbolic link. That made the descriptor-identity fallback
 * ineffective: `pathIdentity` returned the SYMLINK TARGET's identity, so
 * the comparison `isSameFile(opened, pathIdentity(path))` was true for a
 * followed symlink and the very escape the fallback exists to reject was
 * admitted. The fallback silently degraded into a no-op.
 *
 * `lstatSync` reports the link ITSELF, so the comparison now detects a
 * followed symlink: the descriptor's identity (the target) can never equal
 * the path's own identity (the link).
 *
 * When the path cannot be stat'ed at all, the identity is UNKNOWN, and an
 * unknown identity can never prove sameness. The candidate is therefore
 * rejected rather than admitted on an unverifiable comparison.
 */
function pathIdentity(path: string): FileIdentity | undefined {
	try {
		const stat = lstatSync(path, { throwIfNoEntry: false })
		if (stat === undefined) {
			return undefined
		}
		return { dev: stat.dev, ino: stat.ino }
	} catch {
		return undefined
	}
}

/**
 * Whether two file identities denote the SAME file.
 */
function isSameFile(left: FileIdentity | undefined, right: FileIdentity | undefined): boolean {
	if (left === undefined || right === undefined) {
		return false
	}
	return left.dev === right.dev && left.ino === right.ino
}

/**
 * READ ONE capture record candidate, safely.
 *
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the reader opens the candidate with a NO-FOLLOW flag where the
 * platform supports it, then validates the OPENED DESCRIPTOR:
 *
 *   - the descriptor must refer to a REGULAR file (a directory, a
 *     device node or a socket is never a capture record);
 *   - the descriptor's identity must equal the candidate's own
 *     identity, so a followed symlink is detected and rejected even
 *     on a platform without `O_NOFOLLOW`; and
 *   - the read is BOUNDED, so a pathological file cannot stall the
 *     export.
 *
 * A candidate that DISAPPEARS, cannot be opened, or is not a regular
 * file is reported as INACCESSIBLE — never as an invalid record and
 * never as evidence that no event occurred. A candidate that is
 * regular but oversize is reported as INVALID.
 *
 * The reader NEVER writes to, renames or removes the capture root.
 */
function readCaptureCandidate(path: string): CaptureReadOutcome {
	let descriptor: number | undefined
	try {
		descriptor = openSync(path, constants.O_RDONLY | OPEN_NO_FOLLOW)
	} catch {
		// A missing, a disappearing, a symlinked (when the platform
		// supports the no-follow flag) or an unreadable candidate is
		// INACCESSIBLE. It is never silently treated as "no event".
		return { kind: "inaccessible" }
	}
	try {
		const stat = fstatSync(descriptor)
		if (!stat.isFile()) {
			// A directory, a device node or a socket under the capture
			// root is not a capture record.
			return { kind: "inaccessible" }
		}
		if (stat.size > MAX_RECORD_BYTES) {
			return { kind: "invalid" }
		}
		// The opened descriptor must refer to the very file the
		// candidate names. This is what rejects a followed symlink on
		// a platform WITHOUT a no-follow open.
		const opened = descriptorIdentity(descriptor)
		if (!SUPPORTS_NO_FOLLOW_OPEN && !isSameFile(opened, pathIdentity(path))) {
			return { kind: "inaccessible" }
		}
		const buffer = Buffer.allocUnsafe(stat.size)
		let offset = 0
		while (offset < stat.size) {
			const read = readSync(descriptor, buffer, offset, stat.size - offset, offset)
			if (read <= 0) {
				break
			}
			offset += read
		}
		return { kind: "read", contents: buffer.subarray(0, offset).toString("utf8") }
	} catch {
		return { kind: "inaccessible" }
	} finally {
		try {
			closeSync(descriptor)
		} catch {
			// A descriptor that cannot be closed is not a reason to
			// fail the acquisition; the read outcome already stands.
		}
	}
}

/**
 * PRX-01-C1: the generic string acceptance is REMOVED.
 *
 * The incumbent projection accepted ANY non-empty string (truncated at 512
 * characters) for every allowlisted field, so a secret sentinel in a
 * digest field, an absolute operator path in an identity field, and an
 * invalid enum in a stage field all reached the export. Every field now
 * has its OWN validation, and an invalid value is REJECTED or
 * CONSERVATIVELY OMITTED — never truncated and never normalized.
 */

/**
 * Whether a value is a well-formed SHA-256 digest.
 */
function isSha256Hex(value: unknown): value is string {
	return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/.test(value)
}

/**
 * Project ONE instruction-provenance carrier.
 *
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * this projection REUSES the CANONICAL AG-04 validation primitive
 * (`validateInstructionProvenanceCarrier` from `@cline/shared`). The
 * incumbent implementation carried an INDEPENDENT, WEAKER copy of the
 * AG-04 rules, so the reader and the writer could disagree about what a
 * valid carrier is. There is now ONE implementation of the AG-04
 * consistency rules and both sides use it.
 *
 * The canonical primitive REJECTS a carrier that:
 *
 *   - claims `complete` over an EMPTY document inventory — there is no
 *     composition to describe;
 *   - carries a composition identity that does not MATCH the document
 *     inventory it claims to describe (the digest is recomputed from the
 *     inventory for VALIDATION); or
 *   - is otherwise inconsistent under the AG-04-C1 rules.
 *
 * A REJECTED carrier DEGRADES to `unavailable` with NO composition
 * identity and NO documents — it is never dropped silently, and no
 * identity is ever invented.
 *
 * The exporter NEVER rereads the filesystem and NEVER reconstructs a
 * historical provenance from the current content of a document: the
 * observation that travelled with the historical request is what is
 * exported. Recomputing the digest is permitted for VALIDATION only.
 */
function projectInstructionProvenance(candidate: unknown): Record<string, unknown> | undefined {
	if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
		return undefined
	}
	const record = candidate as Record<string, unknown>
	// PRX-01-C1: the observation stage is an ENUM from the incumbent
	// writer's own stage vocabulary. An invalid stage is a contract
	// violation, so the carrier is REJECTED rather than exported with a
	// stage the writer could never have emitted.
	const observationStage = record.observationStage
	if (observationStage !== undefined && (typeof observationStage !== "string" || !CAPTURE_STAGE_VALUES.has(observationStage))) {
		return undefined
	}
	// The CANONICAL AG-04 validation. This is the single implementation
	// of the consistency rules; the reader does not maintain its own.
	const validation = validateInstructionProvenanceCarrier(candidate)
	if (!validation.valid) {
		return undefined
	}
	// PRX-01-C1: the document identities are re-checked for the ABSOLUTE
	// OPERATOR PATH rule that the AG-04 carrier imposes but the canonical
	// validator does not itself police. A carrier carrying an absolute
	// path is rejected, so the operator's directory layout never reaches
	// the archive.
	//
	// PRX-01-C1 (terminal micro-amendment): PROVENANCE IS CONSERVED AFTER
	// PROJECTION.
	//
	// The AG-04 composition digest COVERS each document's rendered NAME
	// (`computeCompositionSha256` includes `document.name ?? ""`). A
	// document property is therefore DIGEST-BEARING: dropping or
	// rewriting it changes the composition identity. The incumbent
	// projection OMITTED a name it could not carry safely (an over-long
	// name, an absolute operator path) while RETAINING the original
	// `compositionSha256`. The exported carrier then described an
	// inventory it no longer matched: re-validating it under the
	// canonical validator REJECTED it, because the recomputed digest
	// over the reduced inventory did not equal the retained identity.
	//
	// The repair is CONSERVATIVE and proportional: the projection never
	// alters a digest-bearing property, and a carrier whose inventory
	// cannot be carried WITHOUT altering one is REJECTED outright
	// (degrading to `unavailable` with no identity and no documents),
	// rather than exported with an identity that misdescribes it.
	//
	// A projected COMPLETE carrier therefore always re-validates as valid
	// under the canonical validator.
	const documents: Record<string, unknown>[] = []
	for (const document of validation.documents) {
		const sourceId = safeDocumentSourceId(document.sourceId)
		if (sourceId === undefined) {
			return undefined
		}
		const projected: Record<string, unknown> = {
			sourceId,
			scope: document.scope,
			contentSha256: document.contentSha256,
		}
		const name = safeName(document.name)
		if (name !== undefined) {
			projected.name = name
		} else if (document.name !== undefined) {
			// PRX-01-C1: the document CARRIED a name that the
			// projection cannot carry. The name is digest-bearing, so
			// omitting it would make the retained composition identity
			// describe a DIFFERENT inventory. The carrier is rejected
			// instead: no identity is invented and no property is
			// silently dropped.
			return undefined
		}
		documents.push(projected)
	}
	return {
		availability: validation.availability,
		...(observationStage !== undefined ? { observationStage } : {}),
		...(validation.compositionSha256 !== undefined ? { compositionSha256: validation.compositionSha256 } : {}),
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
	if (typeof captureStage !== "string" || !CAPTURE_STAGE_VALUES.has(captureStage)) {
		return undefined
	}
	const mode = source.mode
	if (typeof mode !== "string" || !CAPTURE_MODE_VALUES.has(mode)) {
		return undefined
	}
	// PRX-01-C1: the timestamp is the export's ORDERING key. An
	// unparseable timestamp is REJECTED, never repaired.
	if (!isIsoTimestamp(source.timestamp)) {
		return undefined
	}
	const timestamp = source.timestamp
	// PRX-01-C1: the attempt ordinal is a positive integer.
	const attempt = isAttemptOrdinal(source.attempt) ? source.attempt : undefined

	const projectedCorrelation: Record<string, unknown> = {}
	for (const field of CORRELATION_ALLOWLIST) {
		const value = correlation[field]
		if (field === "iteration") {
			// The iteration is a COUNT, not an identity.
			if (isNonNegativeInteger(value)) {
				projectedCorrelation[field] = value
			}
			continue
		}
		if (typeof value === "string") {
			// PRX-01-C1: an IDENTITY is carried only when it is safe.
			// An invalid identity is OMITTED — never truncated, never
			// normalized, and never replaced with a placeholder.
			const safe = safeIdentity(value)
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
	if (summary && typeof summary === "object" && !Array.isArray(summary)) {
		const summaryRecord = summary as Record<string, unknown>
		// PRX-01-C1: `sha256` is a DIGEST and `payloadBytes` /
		// `estimatedTokens` are COUNTS. Each is validated by its own
		// contract; a secret sentinel in a digest field is REJECTED rather
		// than carried.
		if (isSha256Hex(summaryRecord.sha256)) {
			projectedSummary.sha256 = summaryRecord.sha256
		}
		if (isNonNegativeInteger(summaryRecord.payloadBytes)) {
			projectedSummary.payloadBytes = summaryRecord.payloadBytes
		}
		if (isNonNegativeInteger(summaryRecord.estimatedTokens)) {
			projectedSummary.estimatedTokens = summaryRecord.estimatedTokens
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
 *
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the task-identity comparison is no longer CONDITIONAL on the record's
 * task identity being a string. The incumbent rule compared the task
 * identity only when it was a non-empty STRING, so a task identity of
 * any other type (a number, a boolean, an object, an array, `null`)
 * SILENTLY BYPASSED the comparison and the record established SUBJECT
 * MEMBERSHIP — a record that could not even name the subject's task was
 * exported as the subject's own evidence.
 *
 * PRX-01-C1 (terminal micro-amendment): the ABSENT case is now DISTINCT
 * from the MALFORMED case, which restores HISTORICAL CAPTURE COMPATIBILITY.
 *
 * The incumbent writer's `captureCorrelation` SPREADS the request
 * metadata, so a historical record carries a task identity ONLY when the
 * request metadata carried one. A record written by that writer can
 * therefore LEGITIMATELY carry a session identity and NO task identity at
 * all. The amended rule rejected such a record whenever the subject
 * carried a task identity, which destroyed the reader's ability to
 * export the operator's own HISTORICAL captures at all.
 *
 * The rule is now:
 *
 *   - the SESSION identity is MANDATORY and EXACT in every case: a
 *     record without a session identity, or with a different one, is
 *     never admitted; and
 *   - the TASK identity is compared only when BOTH sides carry one. When
 *     the subject carries a task identity and the record carries one,
 *     they must EQUAL — a CONFLICTING task identity is a scope
 *     exclusion; and
 *   - when the record carries NO task identity, it is a SESSION-BOUND
 *     historical record: it is admitted on its EXACT session identity
 *     alone, and it is NEVER given a task attribution it did not carry.
 *
 * A MALFORMED task identity (a number, a boolean, an object, an array,
 * `null`) is NOT an absent one: it is a contract violation and it can
 * never establish subject membership.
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
	const subjectHasTask = typeof subjectTask === "string" && subjectTask.length > 0
	// PRX-01-C1: the record's task identity is read as a THREE-WAY
	// distinction — ABSENT, MALFORMED or PRESENT.
	//
	//   - ABSENT    — the key is not present at all (or is `undefined`).
	//                 This is the HISTORICAL writer record shape: a
	//                 session-bound record with no task attribution.
	//   - MALFORMED — the key is present with a value that is not a
	//                 non-empty string. This is a contract violation and
	//                 never establishes subject membership.
	//   - PRESENT   — a non-empty string task identity.
	const rawRecordTask = correlation.taskId
	const recordTaskAbsent = rawRecordTask === undefined
	const recordTaskPresent = typeof rawRecordTask === "string" && rawRecordTask.length > 0
	if (!recordTaskAbsent && !recordTaskPresent) {
		// A MALFORMED task identity can never establish subject membership.
		return false
	}
	if (!subjectHasTask) {
		// The subject carries no task attribution of its own, so a
		// session-bound record — historical or not — is admitted on its
		// exact session identity alone.
		return true
	}
	if (recordTaskAbsent) {
		// PRX-01-C1: a SESSION-BOUND historical record. It is admitted on
		// its exact session identity and it KEEPS its absent task
		// attribution: the projection never fabricates one.
		return true
	}
	return rawRecordTask === subjectTask
}

/**
 * PRX-01-C1: the reason for an AVAILABLE acquisition.
 *
 * The reason names EACH omission with its own kind, so a reader can
 * never confuse a scope exclusion with a bound omission, an invalid
 * record, an inaccessible candidate or an unscanned candidate.
 */
function buildAvailableReason(counts: {
	readonly eligibleRecordCount: number
	readonly omittedByBoundCount: number
	readonly unscannedCandidateCount: number
	readonly invalidRecordCount: number
	readonly inaccessibleRecordCount: number
}): string {
	const parts: string[] = [`the provider-request capture produced ${counts.eligibleRecordCount} subject records`]
	if (counts.omittedByBoundCount > 0) {
		parts.push(`${counts.omittedByBoundCount} were omitted by the export bound`)
	}
	if (counts.unscannedCandidateCount > 0) {
		parts.push(
			`${counts.unscannedCandidateCount} candidate(s) were not scanned because the acquisition scan bound was reached`,
		)
	}
	if (counts.invalidRecordCount > 0) {
		parts.push(`${counts.invalidRecordCount} record(s) were invalid`)
	}
	if (counts.inaccessibleRecordCount > 0) {
		parts.push(`${counts.inaccessibleRecordCount} candidate(s) were inaccessible`)
	}
	return parts.join("; ")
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
		unscannedCandidateCount: 0,
		unobservedCandidateCount: 0,
		records: [],
	}
}

/**
 * PRX-01-C1: SELECT the scan window from the candidate population.
 *
 * The window is RECENT-PRIORITIZED: the newest candidates (by mtime) are
 * scanned first, so a bounded scan spends its budget on the records most
 * likely to belong to the subject — the incident being exported is, by
 * construction, the most RECENT activity of that session.
 *
 * This matters because the incumbent writer's filename carries NO
 * chronological component: `captureId` is a HASH of the correlation, so
 * the name-sorted population has no time ordering at all and a name-sorted
 * prefix is an ARBITRARY subset of the population.
 *
 * The selection is DETERMINISTIC: candidates with an equal mtime are
 * ordered by name, so the same population always yields the same window.
 *
 * A candidate whose mtime cannot be read is ranked LAST (it is not known
 * to be recent) but is never silently dropped from the population: it
 * remains a candidate and is still counted in `discoveredFileCount`.
 */
function selectScanCandidates(captureRoot: string, candidates: readonly string[], maxScannedCandidates: number): string[] {
	if (candidates.length <= maxScannedCandidates) {
		return [...candidates]
	}
	const ranked = candidates.map((name) => {
		let mtimeMs = Number.NEGATIVE_INFINITY
		try {
			// `lstatSync` does NOT follow a final symlink, so a symlink
			// candidate is never treated as a recent regular record.
			const stat = lstatSync(join(captureRoot, name), { throwIfNoEntry: false })
			if (stat !== undefined) {
				mtimeMs = stat.mtimeMs
			}
		} catch {
			// An unreadable candidate is ranked last; it is still a
			// candidate and is still accounted for.
			mtimeMs = Number.NEGATIVE_INFINITY
		}
		return { name, mtimeMs }
	})
	// Newest first; ties broken by name so the window is deterministic.
	ranked.sort((a, b) => {
		if (a.mtimeMs !== b.mtimeMs) {
			return b.mtimeMs - a.mtimeMs
		}
		return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
	})
	return ranked.slice(0, maxScannedCandidates).map((entry) => entry.name)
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
	/**
	 * PRX-01-C1: the bound on the number of capture CANDIDATES the
	 * acquisition will synchronously open, read and parse.
	 */
	readonly maxScannedCandidates?: number | undefined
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
	// PRX-01-C1: the number of candidates the acquisition did NOT scan.
	// This is the INCOMPLETE SCANNING accounting: it is a DIFFERENT fact
	// from a bound omission (a matched record the export chose not to
	// carry) and from a scope exclusion.
	let unscannedCandidateCount = 0
	const matched: Array<{ record: Record<string, unknown>; timestamp: string; name: string }> = []

	// PRX-01-C1: the acquisition SCAN BOUND.
	//
	// The incumbent `PROVIDER_REQUEST_CAPTURE_MAX_RECORDS` bounds the ARCHIVE
	// OUTPUT only. It does not bound the SYNCHRONOUS acquisition work: the
	// reader opened, read and JSON-parsed EVERY candidate file in the
	// capture root.
	//
	// The measured reality on the operator's RETAINED capture population
	// (read-only measurement, 20194 records / 856.7 MB) was 4461 ms of
	// synchronous acquisition for a subject that matched ZERO of them.
	// That is unbounded work on the incident-export path.
	//
	// The scan bound is applied to the CANDIDATE COUNT, which is the
	// smallest necessary bounded acquisition mechanism: it needs no index,
	// no database, no background service, no new capture format and no
	// retention redesign.
	//
	// PRX-01-C1 (terminal micro-amendment): the scan window is now
	// RECENT-PRIORITIZED, not an arbitrary historical prefix.
	//
	// The incumbent selection took the FIRST `maxScannedCandidates` of the
	// NAME-sorted candidate list and called the result "a PREDICTABLE
	// prefix of the population". That predicate was WRONG about the real
	// capture naming contract: the writer names a record
	// `<captureId>.<stage>.<attempt>.provider-request.json`, and the
	// `captureId` is a HASH of the correlation (`captureIdForCorrelation`),
	// NOT a chronological component. The real capture population therefore
	// has NO name ordering at all: the name-sorted window is an ARBITRARY
	// subset of the population.
	//
	// MEASURED on the operator's RETAINED capture population
	// (~/.vscodium-clinemm/cline-data/provider-request-captures, 20329
	// candidates): the name-sorted 5000-candidate window overlaps the
	// genuinely RECENT 5000-candidate window (by mtime) in only 985
	// entries — 19.7% — and its OLDEST entry is from 2026-12-05 while the
	// population extends to 2026-12-10. The bounded scan was spending its
	// budget on an arbitrary historical prefix and could miss the subject's
	// own recent records entirely.
	//
	// The scan window is now selected by RECENCY (the candidate's mtime,
	// newest first), so the bounded scan spends its budget on the records
	// most likely to belong to the subject — the incident being exported
	// is, by construction, the most RECENT activity of that session. A
	// candidate whose mtime cannot be read is ranked LAST (it is not
	// known to be recent), never silently dropped.
	//
	// The mtime is read with `lstatSync` WITHOUT following a final symlink,
	// consistent with the containment rule above: a symlink candidate is
	// never a recent record.
	//
	// When the scan is truncated, the acquisition reports
	// `unscannedCandidateCount` and the family is NOT reported as a
	// complete zero-event result: the reason states that the scan was
	// incomplete.
	const maxScannedCandidates = input.maxScannedCandidates ?? PROVIDER_REQUEST_CAPTURE_MAX_SCANNED_CANDIDATES
	const scanCandidates = selectScanCandidates(captureRoot, candidates, maxScannedCandidates)
	unscannedCandidateCount = candidates.length - scanCandidates.length

	for (const name of scanCandidates) {
		const path = join(captureRoot, name)
		// An untrusted file must never lead the reader outside the
		// authorized capture root. This lexical check is only a cheap
		// FIRST filter; the load-bearing containment is the no-follow
		// open and the opened-descriptor validation below.
		if (!isInsideRoot(captureRoot, path)) {
			inaccessibleRecordCount++
			continue
		}
		// PRX-01-C1: the record is read through a NO-FOLLOW open whose
		// OPENED DESCRIPTOR is validated. A symbolic link into the
		// capture root is therefore never followed, and a candidate
		// that is not a regular file is never read.
		const outcome = readCaptureCandidate(path)
		if (outcome.kind === "inaccessible") {
			// A record that DISAPPEARS mid-acquisition, that is a
			// symbolic link, or that cannot be opened is an
			// INACCESSIBLE record, never a fabricated one. The export
			// still succeeds and the omission is reported.
			inaccessibleRecordCount++
			continue
		}
		if (outcome.kind === "invalid") {
			invalidRecordCount++
			continue
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(outcome.contents)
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

	// PRX-01-C1: the ZERO-MATCH reason must not present unreadable,
	// malformed or UNSCANNED evidence as proof that no events occurred.
	//
	// The distinct facts are preserved separately:
	//   - a SCOPE EXCLUSION is a scanned record belonging to another subject;
	//   - an INVALID record is a scanned record that could not be described
	//     truthfully;
	//   - an INACCESSIBLE record is a scanned candidate that could not be
	//     read;
	//   - an UNSCANNED candidate is one the scan bound never reached; and
	//   - a BOUND OMISSION is a scanned, matched record the archive bound
	//     chose not to carry.
	//
	// A clean "no events" statement is made ONLY when the whole
	// population was scanned and every candidate was readable and
	// describable. Otherwise the reason names the omission explicitly and
	// the family is reported as LIVE_UNOBSERVABLE rather than as a
	// confirmed zero.
	const evidenceWasIncomplete = unscannedCandidateCount > 0 || invalidRecordCount > 0 || inaccessibleRecordCount > 0

	if (included.length === 0) {
		return {
			availability: evidenceWasIncomplete ? "LIVE_UNOBSERVABLE" : "ENABLED_NO_EVENTS",
			identityScope: "IDENTITY_UNBOUND",
			armed: true,
			reason: evidenceWasIncomplete
				? `the provider-request capture produced no matching record, but the observation was INCOMPLETE: ${unscannedCandidateCount} candidate(s) were not scanned, ${invalidRecordCount} record(s) were invalid and ${inaccessibleRecordCount} candidate(s) were inaccessible; this is not evidence that no events occurred`
				: "the provider-request capture was armed and the capture root was readable, but the subject produced no record",
			discoveredFileCount: candidates.length,
			parsedFileCount,
			matchedRecordCount: matched.length,
			eligibleRecordCount,
			includedRecordCount: 0,
			omittedByBoundCount,
			invalidRecordCount,
			inaccessibleRecordCount,
			excludedByScopeCount,
			unscannedCandidateCount,
			unobservedCandidateCount: unscannedCandidateCount + invalidRecordCount + inaccessibleRecordCount,
			records: [],
		}
	}

	return {
		availability: "AVAILABLE",
		identityScope: "TASK_SCOPED",
		armed: true,
		reason: buildAvailableReason({
			eligibleRecordCount,
			omittedByBoundCount,
			unscannedCandidateCount,
			invalidRecordCount,
			inaccessibleRecordCount,
		}),
		discoveredFileCount: candidates.length,
		parsedFileCount,
		matchedRecordCount: matched.length,
		eligibleRecordCount,
		includedRecordCount: included.length,
		omittedByBoundCount,
		invalidRecordCount,
		inaccessibleRecordCount,
		excludedByScopeCount,
		unscannedCandidateCount,
		unobservedCandidateCount: unscannedCandidateCount + invalidRecordCount + inaccessibleRecordCount,
		records: included.map((entry) => entry.record),
	}
}
