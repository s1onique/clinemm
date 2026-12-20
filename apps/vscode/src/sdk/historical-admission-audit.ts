/**
 * ACT-CLINEMM-HAA-02-P1 — HISTORICAL ADMISSION AUDIT OBSERVATION (passive).
 *
 * WHAT THIS IS. A small, isolated, PASSIVE, read-only retrospective audit
 * component over the incumbent host-generated v2-capture diagnostic JSONL
 * (`apps/vscode/src/sdk/v2-capture.ts#emitV2Capture`). It answers ONLY the
 * descriptive question an operator asks about ONE selected request-scope
 * correlation identity: "what does the historical forensic archive truthfully
 * establish, and what does it NOT establish?"
 *
 * WHAT THE SELECTED SOURCE ACTUALLY OBSERVES. The v2-capture decision chain
 * observes the composed host POLICY decision (`hostDecision.compose.v2`:
 * allow/ask/deny + source) at the approval-request boundary, plus the
 * request-scope entry/terminal markers (`approval.entry.v2`,
 * `approval.terminal.v2`). It does NOT observe the runtime ADMISSION decision
 * (HAA-02-06/07/08/10: admission is in-memory only). This module therefore
 * NEVER produces an admission fact: `event.admissionFact` is the constant
 * "NotEstablished".
 *
 * ATTRIBUTION SCOPE. The selected source carries only a per-request
 * correlationId (short ULID tail) and a commandDigest (`sha256(input)[0..12]`).
 * It carries NO occurrence identity (toolCallId), NO session identity on the
 * decision chain and NO argument-revision binding. This module reports
 * request-scope correlation only; occurrence attribution is NOT establishable
 * from the selected source; session attribution is NOT recorded by the selected
 * source; argument-revision correspondence is always `RevisionUnknown`. A
 * reused correlationId (more than one commandDigest) or conflicting policy
 * observations is reported as `AmbiguousIdentity`; it never silently becomes a
 * positive attribution (addresses the HAA-02-09 P1 limitations).
 *
 * PROVENANCE. The producer is the real host emitter `emitV2Capture`
 * (REAL_SOURCE). This reader validates the strict record contract and code
 * points it accepts; it does NOT authenticate archive bytes, so provenance is
 * reported as structural (`HostEmitterContractShape`) with
 * `authenticity: "NotAuthenticated"` — never as a caller-asserted trust field.
 *
 * DATA MINIMIZATION. Inputs are validated against a strict per-code-point
 * allowlist. Any unexpected top-level field, unexpected data field, unbounded
 * token or wrong type makes the archive `incompatible` and yields NO positive
 * observation. Outputs carry only bounded tokens/booleans/enums; tool names
 * and all other code-point data are validated but NOT carried.
 *
 * FAILURE SEMANTICS. Every function here is total over archive content and
 * never throws on it; absent/unreadable/malformed/incompatible evidence is
 * classified explicitly and stays non-positive. The reader NEVER writes,
 * dispatches, schedules, retries or affects incumbent enforcement. Reading the
 * archive is purely retrospective and descriptive.
 *
 * HISTORICAL-ONLY. The returned observation carries constant non-claims:
 * DurabilityNotEstablished, AuthorizationNeverConferred, EffectNotEstablished
 * and NoRetryRecommended. It is not a credential, replay instruction or
 * recovery input, and it has no operational consumer.
 */
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs"

/** Schema tag of the passive observation document. */
export const HAA02P1_AUDIT_SCHEMA = "haa02p1.historical-audit-observation.v1" as const

export type Haa02p1PolicyDecisionKind = "allow" | "ask" | "deny"

/** Validated, data-minimized `approval.entry.v2` record (toolName is validated but not carried). */
export interface Haa02p1EntryRecord {
	readonly codePoint: "approval.entry.v2"
	readonly correlationId: string
	readonly commandDigest: string
	readonly isCommand?: boolean
}

/** Validated, data-minimized `hostDecision.compose.v2` record. */
export interface Haa02p1DecisionRecord {
	readonly codePoint: "hostDecision.compose.v2"
	readonly correlationId: string
	readonly commandDigest: string
	readonly finalDecision?: Haa02p1PolicyDecisionKind
	readonly finalSource?: string
}

/** Validated, data-minimized `approval.terminal.v2` record. */
export interface Haa02p1TerminalRecord {
	readonly codePoint: "approval.terminal.v2"
	readonly correlationId: string
	readonly commandDigest: string
}

export type Haa02p1MinimizedRecord = Haa02p1EntryRecord | Haa02p1DecisionRecord | Haa02p1TerminalRecord

/** Result of passively reading a v2-capture diagnostic archive. */
export type Haa02p1ArchiveRead =
	| { readonly status: "absent" }
	| { readonly status: "unreadable"; readonly reason: string }
	| { readonly status: "malformed"; readonly reason: string }
	| { readonly status: "incompatible"; readonly reason: string }
	| {
			readonly status: "readable"
			readonly totalRecordCount: number
			readonly records: readonly Haa02p1MinimizedRecord[]
			readonly excludedOtherCodePointRecordCount: number
	  }

/** Operator-selected request-scope correlation identity. */
export interface Haa02p1AuditSelection {
	readonly correlationId: string
	readonly commandDigest?: string
}

export type Haa02p1EvidenceAvailability =
	| "ReadableEvidence"
	| "AbsentEvidence"
	| "UnreadableEvidence"
	| "MalformedEvidence"
	| "IncompatibleEvidence"

export type Haa02p1EventSemantics =
	| "ComposedHostPolicyDecisionObservation"
	| "ApprovalRequestEntryObservationOnly"
	| "ApprovalRequestTerminalObservationOnly"
	| "NoRequestScopeObservation"
	| "ConflictingRequestScopeObservations"
	| "EvidenceUnavailable"

export type Haa02p1CorrelationAttribution = "Attributed" | "Unrelated" | "AmbiguousIdentity" | "Unavailable"

export type Haa02p1PolicyDecisionObservation =
	| { readonly status: "Recorded"; readonly decision: Haa02p1PolicyDecisionKind; readonly source?: string }
	| { readonly status: "Conflicting"; readonly decisions: readonly Haa02p1PolicyDecisionKind[] }
	| { readonly status: "ValueNotRecorded" }
	| { readonly status: "NotRecorded" }
	| { readonly status: "Unavailable" }

/** Constant source-contract provenance block (never caller-asserted). */
const SOURCE_CONTRACT = {
	producer: "apps/vscode/src/sdk/v2-capture.ts#emitV2Capture",
	recordClass: "v2-capture-diagnostic-jsonl",
	provenance: "HostEmitterContractShape",
	authenticity: "NotAuthenticated",
	basis:
		"Incumbent host emitter emitV2Capture writes these records; this passive reader validates the record contract and code points and does not authenticate archive bytes.",
} as const

/** Constant list of what the selected source can never establish. */
const HAA02P1_UNKNOWN: readonly string[] = [
	"admissionDecision",
	"occurrenceIdentity",
	"sessionIdentity",
	"argumentRevisionCorrespondence",
	"toolInvocation",
	"toolOutcome",
	"externalEffect",
	"recordingAcknowledgment",
	"durabilityBeforeEffect",
	"archiveAuthenticity",
]

/** The passive, retrospective, descriptive observation returned to the operator. */
export interface Haa02p1HistoricalAuditObservation {
	readonly schema: typeof HAA02P1_AUDIT_SCHEMA
	readonly selection: { readonly correlationId: string; readonly commandDigest?: string }
	readonly evidence: {
		readonly availability: Haa02p1EvidenceAvailability
		readonly reason?: string
		readonly totalRecordCount: number
		readonly decisionChainRecordCount: number
		readonly excludedOtherCodePointRecordCount: number
		readonly matchedRecordCount: number
	}
	readonly source: typeof SOURCE_CONTRACT
	readonly event: {
		readonly semantics: Haa02p1EventSemantics
		readonly admissionFact: "NotEstablished"
		readonly entryObserved: boolean
		readonly terminalObserved: boolean
		readonly policyDecision: Haa02p1PolicyDecisionObservation
	}
	readonly attribution: {
		readonly correlationScope: "RequestScopeOnly"
		readonly correlation: Haa02p1CorrelationAttribution
		readonly correlationIdReuse: boolean
		/**
		 * ACT-CLINEMM-HAA-02-P2 (I2): true when more than one record of the same
		 * code point was observed for the selected scope. Two structurally
		 * identical records (for example two `approval.entry.v2` markers) mean
		 * unique request identity is NOT established from the selected source —
		 * duplicate/ambiguous evidence never silently becomes a positive
		 * attribution. A validated id or matching digest alone is not uniqueness.
		 */
		readonly duplicateObservation: boolean
		readonly occurrence: "NotEstablishableFromSelectedSource"
		readonly session: "NotRecordedBySelectedSource"
		readonly revisionCorrespondence: "RevisionUnknown"
	}
	readonly acknowledgment: "RecordingAckUnknown"
	readonly durabilityClaim: "DurabilityNotEstablished"
	readonly currentAuthorization: "AuthorizationNeverConferred"
	readonly externalEffect: "EffectNotEstablished"
	readonly retryPosture: "NoRetryRecommended"
	readonly unknown: readonly string[]
}

/** Result of passively reading back a serialized audit observation document. */
export type Haa02p1ObservationRead =
	| { readonly status: "absent" }
	| { readonly status: "malformed"; readonly reason: string }
	| { readonly status: "incompatible"; readonly reason: string }
	| { readonly status: "readable"; readonly observation: Haa02p1HistoricalAuditObservation }

// ---------------------------------------------------------------------------
// 1. Strict input contract (data-minimization allowlists)
// ---------------------------------------------------------------------------

const RECORD_KEYS = ["correlationId", "commandDigest", "codePoint", "scope", "data"] as const
const ENTRY_DATA_KEYS = ["toolName", "isCommand"] as const
const DECISION_DATA_KEYS = ["finalDecision", "finalSource"] as const
const TERMINAL_DATA_KEYS: readonly string[] = []

const CORRELATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const COMMAND_DIGEST_PATTERN = /^(?:[0-9a-f]{12}|no-input|unhashable)$/
const CODE_POINT_PATTERN = /^[a-z][a-zA-Z0-9._-]{0,63}$/
const POLICY_SOURCE_PATTERN = /^[a-z0-9_]{1,64}$/
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/

const POLICY_DECISION_KINDS: readonly Haa02p1PolicyDecisionKind[] = ["allow", "ask", "deny"]

/**
 * ACT-CLINEMM-HAA-02-P2 (I4/I5) — FINITE inspection bounds.
 *
 * The selected consumer is the operator-invoked `ClineMM: Open Diagnostics`
 * quick pick, which reads ONE operator-selected local diagnostic artifact
 * synchronously on the extension host. That surface justifies a small, finite
 * ceiling so an inspection can never do unbounded log processing, block the
 * host, or follow an arbitrary path:
 *
 *   - `maxArchiveBytes`      : the largest v2-capture JSONL artifact accepted;
 *   - `maxArchiveRecords`    : the largest non-empty record count processed;
 *   - `maxArchiveLineLength` : the longest single JSONL line accepted;
 *   - `maxObservationBytes`  : the largest serialized observation document
 *                              accepted by readback.
 *
 * A breach is a clear, bounded NON-POSITIVE outcome (never a partial/trusted
 * subset and never an operational action).
 */
export const HAA02P2_INSPECTION_LIMITS = {
	maxArchiveBytes: 4 * 1024 * 1024,
	maxArchiveRecords: 5000,
	maxArchiveLineLength: 8192,
	maxObservationBytes: 256 * 1024,
} as const

/**
 * ACT-CLINEMM-HAA-02-P2 (I3) — explicit allowlist of the fixed internal
 * diagnostics the reader can emit. An arbitrary free-form reason MUST NOT reach
 * the serialized or human-readable observation, so readback accepts only these
 * exact shapes (a bounded charset is not enough: a sentence of letters would
 * otherwise pass).
 */
const EXACT_AUDIT_REASONS: readonly string[] = [
	"audit archive was absent",
	"audit archive could not be read",
	"audit archive is not a regular file",
	"audit archive exceeds the bounded inspection size limit",
	"audit archive exceeds the bounded record limit",
]
const LINE_AUDIT_REASON_PATTERNS: readonly RegExp[] = [
	/^line \d+ exceeds the bounded line length$/,
	/^line \d+ is not parseable JSON$/,
	/^line \d+ is not a JSON object$/,
	/^line \d+ carries a field outside the v2-capture record contract$/,
	/^line \d+ correlationId is not a bounded identifier token$/,
	/^line \d+ commandDigest is not a bounded digest token$/,
	/^line \d+ codePoint is not a bounded code-point token$/,
	/^line \d+ scope is not request\|process$/,
	/^line \d+ data is not an object$/,
	/^line \d+ [a-z][a-zA-Z0-9._-]{0,63} does not carry request scope$/,
	/^line \d+ approval\.entry\.v2 carries a data field outside the audit allowlist$/,
	/^line \d+ approval\.entry\.v2 isCommand is not boolean$/,
	/^line \d+ approval\.entry\.v2 toolName is not a bounded token$/,
	/^line \d+ hostDecision\.compose\.v2 carries a data field outside the audit allowlist$/,
	/^line \d+ hostDecision\.compose\.v2 finalDecision is not allow\|ask\|deny$/,
	/^line \d+ hostDecision\.compose\.v2 finalSource is not a bounded token$/,
	/^line \d+ approval\.terminal\.v2 carries unexpected data$/,
]

function isBoundedAuditReason(reason: unknown): boolean {
	if (typeof reason !== "string" || reason.length === 0 || reason.length > 200) return false
	if (EXACT_AUDIT_REASONS.includes(reason)) return true
	return LINE_AUDIT_REASON_PATTERNS.some((pattern) => pattern.test(reason))
}

const EVIDENCE_AVAILABILITIES: readonly Haa02p1EvidenceAvailability[] = [
	"ReadableEvidence",
	"AbsentEvidence",
	"UnreadableEvidence",
	"MalformedEvidence",
	"IncompatibleEvidence",
]
const EVENT_SEMANTICS: readonly Haa02p1EventSemantics[] = [
	"ComposedHostPolicyDecisionObservation",
	"ApprovalRequestEntryObservationOnly",
	"ApprovalRequestTerminalObservationOnly",
	"NoRequestScopeObservation",
	"ConflictingRequestScopeObservations",
	"EvidenceUnavailable",
]
const CORRELATION_ATTRIBUTIONS: readonly Haa02p1CorrelationAttribution[] = [
	"Attributed",
	"Unrelated",
	"AmbiguousIdentity",
	"Unavailable",
]

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isNonNegativeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
	return Object.keys(value).every((key) => allowed.includes(key))
}

interface Envelope {
	readonly correlationId: string
	readonly commandDigest: string
	readonly codePoint: string
	readonly scope: "request" | "process"
	readonly data: Record<string, unknown>
}

function validateEnvelope(
	value: Record<string, unknown>,
	lineNumber: number,
): { ok: true; value: Envelope } | { ok: false; reason: string } {
	const unexpected = Object.keys(value).filter((key) => !(RECORD_KEYS as readonly string[]).includes(key))
	if (unexpected.length > 0) {
		return { ok: false, reason: `line ${lineNumber} carries a field outside the v2-capture record contract` }
	}
	const { correlationId, commandDigest, codePoint, scope, data } = value
	if (typeof correlationId !== "string" || !CORRELATION_ID_PATTERN.test(correlationId)) {
		return { ok: false, reason: `line ${lineNumber} correlationId is not a bounded identifier token` }
	}
	if (typeof commandDigest !== "string" || !COMMAND_DIGEST_PATTERN.test(commandDigest)) {
		return { ok: false, reason: `line ${lineNumber} commandDigest is not a bounded digest token` }
	}
	if (typeof codePoint !== "string" || !CODE_POINT_PATTERN.test(codePoint)) {
		return { ok: false, reason: `line ${lineNumber} codePoint is not a bounded code-point token` }
	}
	if (scope !== "request" && scope !== "process") {
		return { ok: false, reason: `line ${lineNumber} scope is not request|process` }
	}
	if (!isPlainRecord(data)) {
		return { ok: false, reason: `line ${lineNumber} data is not an object` }
	}
	return { ok: true, value: { correlationId, commandDigest, codePoint, scope, data } }
}

function parseDecisionChainRecord(
	envelope: Envelope,
	lineNumber: number,
): { ok: true; value: Haa02p1MinimizedRecord } | { ok: false; reason: string } {
	const { codePoint, correlationId, commandDigest, data } = envelope
	if (envelope.scope !== "request") {
		return { ok: false, reason: `line ${lineNumber} ${codePoint} does not carry request scope` }
	}
	if (codePoint === "approval.entry.v2") {
		if (!hasOnlyKeys(data, ENTRY_DATA_KEYS)) {
			return { ok: false, reason: `line ${lineNumber} approval.entry.v2 carries a data field outside the audit allowlist` }
		}
		let isCommand: boolean | undefined
		if ("isCommand" in data) {
			if (typeof data.isCommand === "boolean") {
				isCommand = data.isCommand
			} else {
				return { ok: false, reason: `line ${lineNumber} approval.entry.v2 isCommand is not boolean` }
			}
		}
		if ("toolName" in data) {
			if (typeof data.toolName !== "string" || !TOOL_NAME_PATTERN.test(data.toolName)) {
				return { ok: false, reason: `line ${lineNumber} approval.entry.v2 toolName is not a bounded token` }
			}
		}
		return {
			ok: true,
			value: {
				codePoint: "approval.entry.v2",
				correlationId,
				commandDigest,
				...(isCommand === undefined ? {} : { isCommand }),
			},
		}
	}
	if (codePoint === "hostDecision.compose.v2") {
		if (!hasOnlyKeys(data, DECISION_DATA_KEYS)) {
			return { ok: false, reason: `line ${lineNumber} hostDecision.compose.v2 carries a data field outside the audit allowlist` }
		}
		let finalDecision: Haa02p1PolicyDecisionKind | undefined
		if ("finalDecision" in data) {
			const candidate = data.finalDecision
			if (candidate === "allow" || candidate === "ask" || candidate === "deny") {
				finalDecision = candidate
			} else {
				return { ok: false, reason: `line ${lineNumber} hostDecision.compose.v2 finalDecision is not allow|ask|deny` }
			}
		}
		let finalSource: string | undefined
		if ("finalSource" in data) {
			if (typeof data.finalSource !== "string" || !POLICY_SOURCE_PATTERN.test(data.finalSource)) {
				return { ok: false, reason: `line ${lineNumber} hostDecision.compose.v2 finalSource is not a bounded token` }
			}
			finalSource = data.finalSource
		}
		return {
			ok: true,
			value: {
				codePoint: "hostDecision.compose.v2",
				correlationId,
				commandDigest,
				...(finalDecision === undefined ? {} : { finalDecision }),
				...(finalSource === undefined ? {} : { finalSource }),
			},
		}
	}
	// approval.terminal.v2 — the host emitter writes an empty data object.
	if (!hasOnlyKeys(data, TERMINAL_DATA_KEYS)) {
		return { ok: false, reason: `line ${lineNumber} approval.terminal.v2 carries unexpected data` }
	}
	return { ok: true, value: { codePoint: "approval.terminal.v2", correlationId, commandDigest } }
}

// ---------------------------------------------------------------------------
// 2. Passive archive reading (no writes, no execution, no authority)
// ---------------------------------------------------------------------------

/**
 * Passively reads v2-capture diagnostic JSONL TEXT. Missing/unreadable/
 * malformed/incompatible content is classified explicitly and yields NO
 * decision-chain records (never a partially trusted subset). Other valid code
 * points are counted and excluded from observation; their data is never
 * carried. Never throws on archive content.
 */
export function readHaa02p1AuditArchiveFromText(raw: string | null | undefined): Haa02p1ArchiveRead {
	if (raw === null || raw === undefined) return { status: "absent" }
	// ACT-CLINEMM-HAA-02-P2-C1 (I1): `maxArchiveBytes` is a BYTE ceiling. A
	// JS string is measured in UTF-16 code units (characters), so a character
	// count alone is NOT a byte bound. The cheap character pre-check rejects the
	// obviously oversized input first, and the UTF-8 byte length is then checked
	// against the same ceiling: neither bound is silently weakened.
	if (
		raw.length > HAA02P2_INSPECTION_LIMITS.maxArchiveBytes ||
		Buffer.byteLength(raw, "utf8") > HAA02P2_INSPECTION_LIMITS.maxArchiveBytes
	) {
		return { status: "incompatible", reason: "audit archive exceeds the bounded inspection size limit" }
	}
	const rawLines = raw.split("\n")
	const records: Haa02p1MinimizedRecord[] = []
	let totalRecordCount = 0
	let excludedOtherCodePointRecordCount = 0
	for (let index = 0; index < rawLines.length; index++) {
		const line = rawLines[index].trim()
		if (line.length === 0) continue
		if (line.length > HAA02P2_INSPECTION_LIMITS.maxArchiveLineLength) {
			return { status: "incompatible", reason: `line ${index + 1} exceeds the bounded line length` }
		}
		totalRecordCount += 1
		if (totalRecordCount > HAA02P2_INSPECTION_LIMITS.maxArchiveRecords) {
			return { status: "incompatible", reason: "audit archive exceeds the bounded record limit" }
		}
		const lineNumber = index + 1
		let parsed: unknown
		try {
			parsed = JSON.parse(line)
		} catch {
			return { status: "malformed", reason: `line ${lineNumber} is not parseable JSON` }
		}
		if (!isPlainRecord(parsed)) {
			return { status: "malformed", reason: `line ${lineNumber} is not a JSON object` }
		}
		const envelope = validateEnvelope(parsed, lineNumber)
		if (!envelope.ok) return { status: "incompatible", reason: envelope.reason }
		const codePoint = envelope.value.codePoint
		if (codePoint === "approval.entry.v2" || codePoint === "hostDecision.compose.v2" || codePoint === "approval.terminal.v2") {
			const record = parseDecisionChainRecord(envelope.value, lineNumber)
			if (!record.ok) return { status: "incompatible", reason: record.reason }
			records.push(record.value)
		} else {
			excludedOtherCodePointRecordCount += 1
		}
	}
	return { status: "readable", totalRecordCount, records, excludedOtherCodePointRecordCount }
}

/**
 * ACT-CLINEMM-HAA-02-P2-C1 (I1) — the INCUMBENT defensive local-read pattern
 * (`apps/vscode/src/sdk/provider-request-capture-export.ts#readCaptureCandidate`,
 * PRX-01-C1), applied to the passive audit read.
 *
 * The predecessor observed eligibility with `lstatSync` and then read by PATH
 * with `readFileSync`. Node.js documents that a file descriptor and the path it
 * was opened from are not the same identity, and warns against separating an
 * eligibility observation from the subsequent file operation: the object that
 * is read would not be the object that was validated. The read below is bound
 * to the OPENED DESCRIPTOR instead:
 *
 *   1. `openSync` with `O_NOFOLLOW` where the platform supports it, so a final
 *      component that is a symbolic link is refused by the kernel;
 *   2. `fstatSync(descriptor)` — regular-file eligibility and the size ceiling
 *      are tested on the object actually opened, never on an earlier estimate;
 *   3. where the platform has no `O_NOFOLLOW`, the opened descriptor identity
 *      `(dev, ino)` must equal the `lstatSync` identity of the candidate path,
 *      so a followed symlink is still detected and refused;
 *   4. the bounded read runs ON THAT DESCRIPTOR and the descriptor is closed in
 *      `finally` — no write, no rename, no residual handle, no temp artifact;
 *   5. an accepted length that differs from the opened size is inconsistent
 *      input (concurrently truncated), never a complete archive.
 */
const HAA02P2_OPEN_NO_FOLLOW = (constants as { O_NOFOLLOW?: number }).O_NOFOLLOW ?? 0
/** Whether the host platform exposes a no-follow open. */
const HAA02P2_SUPPORTS_NO_FOLLOW_OPEN = HAA02P2_OPEN_NO_FOLLOW !== 0

/** Identity of one local object, used to prove a descriptor is the candidate. */
interface Haa02p2FileIdentity {
	readonly dev: number
	readonly ino: number
}

function haa02p2DescriptorIdentity(descriptor: number): Haa02p2FileIdentity | undefined {
	try {
		const stat = fstatSync(descriptor)
		return { dev: stat.dev, ino: stat.ino }
	} catch {
		return undefined
	}
}

function haa02p2PathIdentity(path: string): Haa02p2FileIdentity | undefined {
	try {
		const stat = lstatSync(path, { throwIfNoEntry: false })
		// A final symbolic link, a directory, a FIFO or a device is not an
		// eligible artifact, and its own identity must never stand in for a
		// regular file's identity.
		if (stat === undefined || stat.isSymbolicLink() || !stat.isFile()) return undefined
		return { dev: stat.dev, ino: stat.ino }
	} catch {
		return undefined
	}
}

function haa02p2IsSameFile(left: Haa02p2FileIdentity | undefined, right: Haa02p2FileIdentity | undefined): boolean {
	if (left === undefined || right === undefined) return false
	return left.dev === right.dev && left.ino === right.ino
}

/**
 * Passively reads a v2-capture diagnostic archive from a local path. A missing
 * file is classified `absent`; any other read failure is `unreadable`. The file
 * is never modified, nothing is created and the descriptor is always closed.
 * The size ceiling applies to the object actually opened and to the bytes
 * actually accepted, so an oversized or concurrently changing artifact is
 * refused instead of being accepted as a truncated archive.
 */
export function readHaa02p1AuditArchiveFromFile(filePath: string): Haa02p1ArchiveRead {
	let descriptor: number
	try {
		descriptor = openSync(filePath, constants.O_RDONLY | HAA02P2_OPEN_NO_FOLLOW)
	} catch (error) {
		const code = isPlainRecord(error) ? error.code : undefined
		if (code === "ENOENT") return { status: "absent" }
		// ELOOP is the kernel refusing a final symbolic link.
		if (code === "ELOOP") return { status: "unreadable", reason: "audit archive is not a regular file" }
		return { status: "unreadable", reason: "audit archive could not be read" }
	}
	let accepted: Buffer
	try {
		let stat: ReturnType<typeof fstatSync>
		try {
			stat = fstatSync(descriptor)
		} catch {
			return { status: "unreadable", reason: "audit archive could not be read" }
		}
		if (!stat.isFile()) {
			return { status: "unreadable", reason: "audit archive is not a regular file" }
		}
		if (!HAA02P2_SUPPORTS_NO_FOLLOW_OPEN) {
			// Without O_NOFOLLOW the open may have followed a final symlink, so
			// the opened object must be the very object the candidate path
			// names. An unverifiable comparison is a refusal, never an
			// admission.
			if (!haa02p2IsSameFile(haa02p2DescriptorIdentity(descriptor), haa02p2PathIdentity(filePath))) {
				return { status: "unreadable", reason: "audit archive is not a regular file" }
			}
		}
		if (stat.size > HAA02P2_INSPECTION_LIMITS.maxArchiveBytes) {
			return { status: "incompatible", reason: "audit archive exceeds the bounded inspection size limit" }
		}
		const buffer = Buffer.allocUnsafe(stat.size)
		let offset = 0
		try {
			while (offset < stat.size) {
				const read = readSync(descriptor, buffer, offset, stat.size - offset, offset)
				if (read <= 0) break
				offset += read
			}
		} catch {
			return { status: "unreadable", reason: "audit archive could not be read" }
		}
		// The accepted content must be the whole object that was opened. A short
		// read means the artifact changed under the read: that is inconsistent
		// evidence, never a complete archive.
		if (offset !== stat.size) {
			return { status: "unreadable", reason: "audit archive could not be read" }
		}
		accepted = buffer
	} finally {
		try {
			closeSync(descriptor)
		} catch {
			// A descriptor that cannot be closed does not change the read
			// outcome; the read itself already stands.
		}
	}
	if (accepted.length > HAA02P2_INSPECTION_LIMITS.maxArchiveBytes) {
		return { status: "incompatible", reason: "audit archive exceeds the bounded inspection size limit" }
	}
	return readHaa02p1AuditArchiveFromText(accepted.toString("utf8"))
}

// ---------------------------------------------------------------------------
// 3. Passive observation (descriptive, historical-only, no authority)
// ---------------------------------------------------------------------------

function constantFields() {
	return {
		schema: HAA02P1_AUDIT_SCHEMA,
		source: SOURCE_CONTRACT,
		acknowledgment: "RecordingAckUnknown",
		durabilityClaim: "DurabilityNotEstablished",
		currentAuthorization: "AuthorizationNeverConferred",
		externalEffect: "EffectNotEstablished",
		retryPosture: "NoRetryRecommended",
		unknown: HAA02P1_UNKNOWN,
	} as const
}

function normalizeSelection(selection: Haa02p1AuditSelection): {
	readonly correlationId: string
	readonly commandDigest?: string
} {
	if (typeof selection.correlationId !== "string" || !CORRELATION_ID_PATTERN.test(selection.correlationId)) {
		throw new Error("HAA02P1 audit selection correlationId is not a bounded identifier token")
	}
	if (selection.commandDigest !== undefined) {
		if (typeof selection.commandDigest !== "string" || !COMMAND_DIGEST_PATTERN.test(selection.commandDigest)) {
			throw new Error("HAA02P1 audit selection commandDigest is not a bounded digest token")
		}
		return { correlationId: selection.correlationId, commandDigest: selection.commandDigest }
	}
	return { correlationId: selection.correlationId }
}

function unavailableObservation(
	selection: { readonly correlationId: string; readonly commandDigest?: string },
	availability: Haa02p1EvidenceAvailability,
	reason: string,
): Haa02p1HistoricalAuditObservation {
	return {
		...constantFields(),
		selection,
		evidence: {
			availability,
			reason,
			totalRecordCount: 0,
			decisionChainRecordCount: 0,
			excludedOtherCodePointRecordCount: 0,
			matchedRecordCount: 0,
		},
		event: {
			semantics: "EvidenceUnavailable",
			admissionFact: "NotEstablished",
			entryObserved: false,
			terminalObserved: false,
			policyDecision: { status: "Unavailable" },
		},
		attribution: {
			correlationScope: "RequestScopeOnly",
			correlation: "Unavailable",
			correlationIdReuse: false,
			duplicateObservation: false,
			occurrence: "NotEstablishableFromSelectedSource",
			session: "NotRecordedBySelectedSource",
			revisionCorrespondence: "RevisionUnknown",
		},
	}
}

/**
 * Produces the passive historical observation for ONE selected request-scope
 * correlation identity. Pure: never writes, dispatches, schedules, retries or
 * mutates its inputs. Evidence that is absent/unrelated/ambiguous/incomplete or
 * conflicting never becomes a positive observation. This function never
 * returns an admission fact (`event.admissionFact` is always "NotEstablished").
 */
export function observeHaa02p1HistoricalAudit(
	archive: Haa02p1ArchiveRead,
	selectionInput: Haa02p1AuditSelection,
): Haa02p1HistoricalAuditObservation {
	const selection = normalizeSelection(selectionInput)
	if (archive.status !== "readable") {
		if (archive.status === "absent") {
			return unavailableObservation(selection, "AbsentEvidence", "audit archive was absent")
		}
		if (archive.status === "unreadable") {
			return unavailableObservation(selection, "UnreadableEvidence", archive.reason)
		}
		if (archive.status === "malformed") {
			return unavailableObservation(selection, "MalformedEvidence", archive.reason)
		}
		return unavailableObservation(selection, "IncompatibleEvidence", archive.reason)
	}
	const candidateRecords = archive.records.filter((record) => record.correlationId === selection.correlationId)
	const digestVariants = new Set(candidateRecords.map((record) => record.commandDigest))
	const correlationIdReuse = digestVariants.size > 1
	const matched =
		selection.commandDigest === undefined
			? candidateRecords
			: candidateRecords.filter((record) => record.commandDigest === selection.commandDigest)
	const evidenceBase = {
		availability: "ReadableEvidence" as const,
		totalRecordCount: archive.totalRecordCount,
		decisionChainRecordCount: archive.records.length,
		excludedOtherCodePointRecordCount: archive.excludedOtherCodePointRecordCount,
		matchedRecordCount: matched.length,
	}
	if (matched.length === 0) {
		return {
			...constantFields(),
			selection,
			evidence: evidenceBase,
			event: {
				semantics: "NoRequestScopeObservation",
				admissionFact: "NotEstablished",
				entryObserved: false,
				terminalObserved: false,
				policyDecision: { status: "NotRecorded" },
			},
			attribution: {
				correlationScope: "RequestScopeOnly",
				correlation: "Unrelated",
				correlationIdReuse,
				duplicateObservation: false,
				occurrence: "NotEstablishableFromSelectedSource",
				session: "NotRecordedBySelectedSource",
				revisionCorrespondence: "RevisionUnknown",
			},
		}
	}
	const entryObserved = matched.some((record) => record.codePoint === "approval.entry.v2")
	const terminalObserved = matched.some((record) => record.codePoint === "approval.terminal.v2")
	const decisionRecords = matched.filter(
		(record): record is Haa02p1DecisionRecord => record.codePoint === "hostDecision.compose.v2",
	)
	// I2: unique request identity is NOT inferred from a validated id or a
	// matching digest alone. A single request-scope decision chain carries at
	// most one entry marker, one composed decision and one terminal marker. If a
	// code point appears more than once for the selected scope, the evidence is
	// duplicated (the id may have been reused across identical inputs), so the
	// observation stays conservatively ambiguous and never a positive attribution.
	const entryMarkerCount = matched.filter((record) => record.codePoint === "approval.entry.v2").length
	const terminalMarkerCount = matched.filter((record) => record.codePoint === "approval.terminal.v2").length
	const duplicateObservation = entryMarkerCount > 1 || terminalMarkerCount > 1 || decisionRecords.length > 1
	const decisionValues = new Set<Haa02p1PolicyDecisionKind>()
	let decisionRecordsWithoutValue = 0
	for (const record of decisionRecords) {
		if (record.finalDecision === undefined) decisionRecordsWithoutValue += 1
		else decisionValues.add(record.finalDecision)
	}
	const decisions = Array.from(decisionValues).sort()
	let policyDecision: Haa02p1PolicyDecisionObservation
	if (decisionRecords.length === 0) {
		policyDecision = { status: "NotRecorded" }
	} else if (decisions.length > 1) {
		policyDecision = { status: "Conflicting", decisions }
	} else if (decisions.length === 1 && decisionRecordsWithoutValue === 0) {
		const sources = new Set<string>()
		for (const record of decisionRecords) {
			if (record.finalSource !== undefined) sources.add(record.finalSource)
		}
		if (sources.size === 1 && decisionRecords.every((record) => record.finalSource !== undefined)) {
			policyDecision = { status: "Recorded", decision: decisions[0], source: Array.from(sources)[0] }
		} else {
			policyDecision = { status: "Recorded", decision: decisions[0] }
		}
	} else {
		policyDecision = { status: "ValueNotRecorded" }
	}
	let semantics: Haa02p1EventSemantics
	if (policyDecision.status === "Conflicting") {
		semantics = "ConflictingRequestScopeObservations"
	} else if (policyDecision.status === "Recorded" || policyDecision.status === "ValueNotRecorded") {
		semantics = "ComposedHostPolicyDecisionObservation"
	} else if (entryObserved) {
		semantics = "ApprovalRequestEntryObservationOnly"
	} else if (terminalObserved) {
		semantics = "ApprovalRequestTerminalObservationOnly"
	} else {
		semantics = "NoRequestScopeObservation"
	}
	const correlation: Haa02p1CorrelationAttribution =
		correlationIdReuse || duplicateObservation || policyDecision.status === "Conflicting"
			? "AmbiguousIdentity"
			: "Attributed"
	return {
		...constantFields(),
		selection,
		evidence: evidenceBase,
		event: {
			semantics,
			admissionFact: "NotEstablished",
			entryObserved,
			terminalObserved,
			policyDecision,
		},
		attribution: {
			correlationScope: "RequestScopeOnly",
			correlation,
			correlationIdReuse,
			duplicateObservation,
			occurrence: "NotEstablishableFromSelectedSource",
			session: "NotRecordedBySelectedSource",
			revisionCorrespondence: "RevisionUnknown",
		},
	}
}

/** Convenience: passively read a local archive file and observe the selected scope. */
export function observeHaa02p1HistoricalAuditFromFile(
	filePath: string,
	selection: Haa02p1AuditSelection,
): Haa02p1HistoricalAuditObservation {
	return observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromFile(filePath), selection)
}

/** Serializes a passive observation document to JSON text. Pure; writes nothing. */
export function serializeHaa02p1Observation(observation: Haa02p1HistoricalAuditObservation): string {
	return JSON.stringify(observation, null, 2)
}

// ---------------------------------------------------------------------------
// 4. Passive observation readback (strict; preserves facts, rejects inflation)
// ---------------------------------------------------------------------------

const OBSERVATION_KEYS = [
	"schema",
	"selection",
	"evidence",
	"source",
	"event",
	"attribution",
	"acknowledgment",
	"durabilityClaim",
	"currentAuthorization",
	"externalEffect",
	"retryPosture",
	"unknown",
] as const
const OBSERVATION_SELECTION_KEYS = ["correlationId", "commandDigest"] as const
const OBSERVATION_EVIDENCE_KEYS = [
	"availability",
	"reason",
	"totalRecordCount",
	"decisionChainRecordCount",
	"excludedOtherCodePointRecordCount",
	"matchedRecordCount",
] as const
const OBSERVATION_SOURCE_KEYS = ["producer", "recordClass", "provenance", "authenticity", "basis"] as const
const OBSERVATION_EVENT_KEYS = ["semantics", "admissionFact", "entryObserved", "terminalObserved", "policyDecision"] as const
const OBSERVATION_ATTRIBUTION_KEYS = [
	"correlationScope",
	"correlation",
	"correlationIdReuse",
	"duplicateObservation",
	"occurrence",
	"session",
	"revisionCorrespondence",
] as const

function validatePolicyDecision(value: unknown): string | null {
	if (!isPlainRecord(value)) return "policyDecision is not an object"
	const status = value.status
	if (status === "Recorded") {
		if (!hasOnlyKeys(value, ["status", "decision", "source"])) return "policyDecision carries an unexpected field"
		if (!POLICY_DECISION_KINDS.includes(value.decision as Haa02p1PolicyDecisionKind)) {
			return "policyDecision decision is not allow|ask|deny"
		}
		if (
			value.source !== undefined &&
			(typeof value.source !== "string" || !POLICY_SOURCE_PATTERN.test(value.source))
		) {
			return "policyDecision source is not a bounded token"
		}
		return null
	}
	if (status === "Conflicting") {
		if (!hasOnlyKeys(value, ["status", "decisions"])) return "policyDecision carries an unexpected field"
		if (!Array.isArray(value.decisions) || value.decisions.length < 2) {
			return "policyDecision conflicting decisions are invalid"
		}
		for (const decision of value.decisions) {
			if (!POLICY_DECISION_KINDS.includes(decision as Haa02p1PolicyDecisionKind)) {
				return "policyDecision conflicting decision is not allow|ask|deny"
			}
		}
		// I1: the conflict set is a canonical, deduplicated, sorted membership;
		// an unsorted or duplicated list is not the observation the reader emits.
		const canonical = Array.from(new Set(value.decisions as Haa02p1PolicyDecisionKind[])).sort()
		if (canonical.length !== value.decisions.length || canonical.join(",") !== (value.decisions as string[]).join(",")) {
			return "policyDecision conflicting decisions are not canonical"
		}
		return null
	}
	if (status === "ValueNotRecorded" || status === "NotRecorded" || status === "Unavailable") {
		if (!hasOnlyKeys(value, ["status"])) return "policyDecision carries an unexpected field"
		return null
	}
	return "policyDecision status is not recognized"
}

/**
 * ACT-CLINEMM-HAA-02-P2 (I1) — cross-field semantic coherence of a serialized
 * observation document. A structurally well-formed document whose availability,
 * counts, event facts, attribution and ambiguity indicators disagree is NOT a
 * truthful observation: it is rejected as `incompatible`, never surfaced as a
 * positive attribution. Unsupported or contradictory observations stay
 * non-positive.
 */
function validateObservationCoherence(value: Record<string, unknown>): string | null {
	const evidence = value.evidence as Record<string, unknown>
	const event = value.event as Record<string, unknown>
	const attribution = value.attribution as Record<string, unknown>
	const policyDecision = event.policyDecision as Record<string, unknown>

	const availability = evidence.availability as Haa02p1EvidenceAvailability
	const total = evidence.totalRecordCount as number
	const decisionChain = evidence.decisionChainRecordCount as number
	const excluded = evidence.excludedOtherCodePointRecordCount as number
	const matched = evidence.matchedRecordCount as number
	const reasonPresent = evidence.reason !== undefined
	const readable = availability === "ReadableEvidence"

	const entryObserved = event.entryObserved as boolean
	const terminalObserved = event.terminalObserved as boolean
	const correlation = attribution.correlation as Haa02p1CorrelationAttribution
	const reuse = attribution.correlationIdReuse as boolean
	const duplicate = attribution.duplicateObservation as boolean
	const semantics = event.semantics as Haa02p1EventSemantics
	const decisionStatus = policyDecision.status as string

	if (!readable) {
		if (total !== 0 || decisionChain !== 0 || excluded !== 0 || matched !== 0) {
			return "unavailable evidence must report zero counts"
		}
		if (semantics !== "EvidenceUnavailable") return "unavailable evidence must not report observed semantics"
		if (entryObserved || terminalObserved) return "unavailable evidence must not report observed markers"
		if (decisionStatus !== "Unavailable") return "unavailable evidence must report an Unavailable policy decision"
		if (correlation !== "Unavailable") return "unavailable evidence must report Unavailable attribution"
		if (reuse || duplicate) return "unavailable evidence must not report an ambiguous observation"
		if (!reasonPresent) return "unavailable evidence must carry a reason"
		return null
	}

	if (reasonPresent) return "readable evidence must not carry an unavailable reason"
	if (decisionChain + excluded !== total) return "evidence counts are not conserved"
	if (matched > decisionChain) return "matched record count exceeds the decision-chain record count"

	if (matched === 0) {
		if (semantics !== "NoRequestScopeObservation") return "an unrelated selection must not report observed semantics"
		if (entryObserved || terminalObserved) return "an unrelated selection must not report observed markers"
		if (decisionStatus !== "NotRecorded") return "an unrelated selection must report NotRecorded"
		if (correlation !== "Unrelated") return "an unrelated selection must report Unrelated attribution"
		if (duplicate) return "an unrelated selection cannot report a duplicated observation"
		return null
	}

	if (semantics === "EvidenceUnavailable" || semantics === "NoRequestScopeObservation") {
		return "a matched selection must report matched semantics"
	}
	if (correlation !== "Attributed" && correlation !== "AmbiguousIdentity") {
		return "a matched selection must report a matched attribution"
	}
	const ambiguous = reuse || duplicate || decisionStatus === "Conflicting"
	if (ambiguous && correlation !== "AmbiguousIdentity") {
		return "ambiguous evidence must never become a positive attribution"
	}
	if (!ambiguous && correlation !== "Attributed") {
		return "correlation attribution is inconsistent with the ambiguity indicators"
	}

	if (decisionStatus === "Conflicting") {
		if (semantics !== "ConflictingRequestScopeObservations") {
			return "a conflicting policy decision must report conflicting semantics"
		}
		return null
	}
	if (decisionStatus === "Recorded" || decisionStatus === "ValueNotRecorded") {
		if (semantics !== "ComposedHostPolicyDecisionObservation") {
			return "a recorded policy decision must report composed-decision semantics"
		}
		return null
	}
	if (decisionStatus === "NotRecorded") {
		if (entryObserved) {
			if (semantics !== "ApprovalRequestEntryObservationOnly") {
				return "an entry-only observation must report entry semantics"
			}
			return null
		}
		if (terminalObserved) {
			if (semantics !== "ApprovalRequestTerminalObservationOnly") {
				return "a terminal-only observation must report terminal semantics"
			}
			return null
		}
		return "a matched selection without a decision or marker is incoherent"
	}
	return "policy decision status is not coherent with readable evidence"
}

/**
 * Validates a parsed passive observation document against the frozen schema,
 * allowlists and constant non-claims. Returns a precise reason, or null when
 * the document is contract-valid. Any attempt to inflate a non-claim (for
 * example claiming durability or execution authority) is rejected.
 */
function validateObservationDocument(value: unknown): string | null {
	if (!isPlainRecord(value)) return "observation document is not an object"
	if (!hasOnlyKeys(value, OBSERVATION_KEYS)) return "observation document carries an unexpected field"
	if (value.schema !== HAA02P1_AUDIT_SCHEMA) return "observation schema tag mismatch"
	const selection = value.selection
	if (!isPlainRecord(selection) || !hasOnlyKeys(selection, OBSERVATION_SELECTION_KEYS)) return "selection block is malformed"
	if (typeof selection.correlationId !== "string" || !CORRELATION_ID_PATTERN.test(selection.correlationId)) {
		return "selection correlationId is not a bounded token"
	}
	if (
		selection.commandDigest !== undefined &&
		(typeof selection.commandDigest !== "string" || !COMMAND_DIGEST_PATTERN.test(selection.commandDigest))
	) {
		return "selection commandDigest is not a bounded token"
	}
	const evidence = value.evidence
	if (!isPlainRecord(evidence) || !hasOnlyKeys(evidence, OBSERVATION_EVIDENCE_KEYS)) return "evidence block is malformed"
	if (!EVIDENCE_AVAILABILITIES.includes(evidence.availability as Haa02p1EvidenceAvailability)) {
		return "evidence availability is not recognized"
	}
	if (evidence.reason !== undefined && !isBoundedAuditReason(evidence.reason)) {
		return "evidence reason is not a bounded internal diagnostic"
	}
	if (
		!isNonNegativeInteger(evidence.totalRecordCount) ||
		!isNonNegativeInteger(evidence.decisionChainRecordCount) ||
		!isNonNegativeInteger(evidence.excludedOtherCodePointRecordCount) ||
		!isNonNegativeInteger(evidence.matchedRecordCount)
	) {
		return "evidence counts are invalid"
	}
	const source = value.source
	if (!isPlainRecord(source) || !hasOnlyKeys(source, OBSERVATION_SOURCE_KEYS)) return "source block is malformed"
	if (
		source.producer !== SOURCE_CONTRACT.producer ||
		source.recordClass !== SOURCE_CONTRACT.recordClass ||
		source.provenance !== SOURCE_CONTRACT.provenance ||
		source.authenticity !== SOURCE_CONTRACT.authenticity ||
		source.basis !== SOURCE_CONTRACT.basis
	) {
		return "source provenance contract mismatch"
	}
	const event = value.event
	if (!isPlainRecord(event) || !hasOnlyKeys(event, OBSERVATION_EVENT_KEYS)) return "event block is malformed"
	if (!EVENT_SEMANTICS.includes(event.semantics as Haa02p1EventSemantics)) return "event semantics is not recognized"
	if (event.admissionFact !== "NotEstablished") return "event admissionFact must be NotEstablished"
	if (typeof event.entryObserved !== "boolean" || typeof event.terminalObserved !== "boolean") {
		return "event observation flags are invalid"
	}
	const decisionReason = validatePolicyDecision(event.policyDecision)
	if (decisionReason !== null) return decisionReason
	const attribution = value.attribution
	if (!isPlainRecord(attribution) || !hasOnlyKeys(attribution, OBSERVATION_ATTRIBUTION_KEYS)) {
		return "attribution block is malformed"
	}
	if (attribution.correlationScope !== "RequestScopeOnly") return "attribution correlationScope must be RequestScopeOnly"
	if (!CORRELATION_ATTRIBUTIONS.includes(attribution.correlation as Haa02p1CorrelationAttribution)) {
		return "attribution correlation is not recognized"
	}
	if (typeof attribution.correlationIdReuse !== "boolean") return "attribution correlationIdReuse is invalid"
	if (attribution.occurrence !== "NotEstablishableFromSelectedSource") {
		return "attribution occurrence must remain unavailable"
	}
	if (attribution.session !== "NotRecordedBySelectedSource") return "attribution session must remain unavailable"
	if (attribution.revisionCorrespondence !== "RevisionUnknown") {
		return "attribution revisionCorrespondence must remain RevisionUnknown"
	}
	if (value.acknowledgment !== "RecordingAckUnknown") return "acknowledgment must remain RecordingAckUnknown"
	if (value.durabilityClaim !== "DurabilityNotEstablished") return "durabilityClaim must remain DurabilityNotEstablished"
	if (value.currentAuthorization !== "AuthorizationNeverConferred") {
		return "currentAuthorization must remain AuthorizationNeverConferred"
	}
	if (value.externalEffect !== "EffectNotEstablished") return "externalEffect must remain EffectNotEstablished"
	if (value.retryPosture !== "NoRetryRecommended") return "retryPosture must remain NoRetryRecommended"
	const unknown = value.unknown
	if (!Array.isArray(unknown) || unknown.length !== HAA02P1_UNKNOWN.length) return "unknown list is invalid"
	for (let index = 0; index < HAA02P1_UNKNOWN.length; index++) {
		if (unknown[index] !== HAA02P1_UNKNOWN[index]) {
			return "unknown list must restate the constant non-claims"
		}
	}
	return validateObservationCoherence(value)
}

/**
 * Passively reads back a serialized observation document. Absent/malformed/
 * incompatible documents are classified explicitly and yield no observation.
 */
export function readHaa02p1ObservationFromText(raw: string | null | undefined): Haa02p1ObservationRead {
	if (raw === null || raw === undefined) return { status: "absent" }
	const text = raw.trim()
	if (text.length === 0) return { status: "absent" }
	if (text.length > HAA02P2_INSPECTION_LIMITS.maxObservationBytes) {
		return { status: "incompatible", reason: "observation document exceeds the bounded inspection size limit" }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		return { status: "malformed", reason: "observation document is not parseable JSON" }
	}
	const reason = validateObservationDocument(parsed)
	if (reason !== null) return { status: "incompatible", reason }
	return { status: "readable", observation: parsed as Haa02p1HistoricalAuditObservation }
}

// ---------------------------------------------------------------------------
// 5. Human-readable readout (descriptive only; no operational action)
// ---------------------------------------------------------------------------

function describePolicyDecision(observation: Haa02p1PolicyDecisionObservation): string {
	switch (observation.status) {
		case "Recorded":
			return `Recorded decision=${observation.decision}${
				observation.source === undefined ? "" : ` source=${observation.source}`
			}`
		case "Conflicting":
			return `Conflicting decisions=${observation.decisions.join(",")}`
		case "ValueNotRecorded":
			return "ValueNotRecorded"
		case "NotRecorded":
			return "NotRecorded"
		case "Unavailable":
			return "Unavailable"
	}
}

/**
 * Renders a minimized, deterministic operator readout of a passive historical
 * audit observation. It carries only bounded values already present in the
 * observation and restates the constant non-claims. It performs no action.
 */
export function formatHaa02p1ObservationForHuman(observation: Haa02p1HistoricalAuditObservation): string {
	const scope =
		observation.selection.commandDigest === undefined
			? `correlationId=${observation.selection.correlationId}`
			: `correlationId=${observation.selection.correlationId} commandDigest=${observation.selection.commandDigest}`
	const reason = observation.evidence.reason === undefined ? "" : ` (${observation.evidence.reason})`
	return [
		"HAA-02 passive historical admission audit observation (passive, retrospective, descriptive only)",
		"reading: this is a GENERATED text copy; inspecting it does not modify the selected source artifact, and this copy is not an immutable document",
		"scope: observes the composed host POLICY decision at the approval-request boundary; it is NOT a runtime admission decision",
		`schema: ${observation.schema}`,
		`selected request scope: ${scope}`,
		`evidence availability: ${observation.evidence.availability}${reason}`,
		`record counts: total=${observation.evidence.totalRecordCount} decisionChain=${observation.evidence.decisionChainRecordCount} excludedOther=${observation.evidence.excludedOtherCodePointRecordCount} matched=${observation.evidence.matchedRecordCount}`,
		`source: ${observation.source.producer} [${observation.source.recordClass}] provenance=${observation.source.provenance} authenticity=${observation.source.authenticity}`,
		`event semantics: ${observation.event.semantics}`,
		`policy decision observation: ${describePolicyDecision(observation.event.policyDecision)}`,
		`entry observed: ${observation.event.entryObserved}; terminal observed: ${observation.event.terminalObserved}`,
		`admission fact: ${observation.event.admissionFact} (this source does not observe admission)`,
		`attribution: correlationScope=${observation.attribution.correlationScope} correlation=${observation.attribution.correlation} correlationIdReuse=${observation.attribution.correlationIdReuse} duplicateObservation=${observation.attribution.duplicateObservation}`,
		`attribution limits: occurrence=${observation.attribution.occurrence} session=${observation.attribution.session} revision=${observation.attribution.revisionCorrespondence}`,
		`acknowledgment: ${observation.acknowledgment}`,
		`non-claims: durability=${observation.durabilityClaim} currentAuthorization=${observation.currentAuthorization} externalEffect=${observation.externalEffect} retry=${observation.retryPosture}`,
		`unknown: ${observation.unknown.join(", ")}`,
	].join("\n")
}
