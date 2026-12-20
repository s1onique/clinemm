/**
 * ACT-CLINEMM-HAA-02-09 — PASSIVE ADMISSION EVIDENCE REPRESENTATION (candidate).
 *
 * WHAT THIS IS. One minimal, PASSIVE, read-only representation + interpreter for
 * ATTRIBUTABLE HISTORICAL ADMISSION EVIDENCE, written against the read-only
 * contract frozen by ACT-CLINEMM-HAA-02-08
 * (tools/formal-verification/verification/haa0208.admission-evidence-contract.dfy).
 *
 * It answers ONLY the descriptive question:
 *
 *   "Given the available historical records that concern ONE selected occurrence,
 *    what do they truthfully establish?"
 *
 * It NEVER answers whether anything should execute, be retried, replayed or
 * recovered. It is connected to no controller, approval authority, scheduler,
 * dispatch path, agent runtime, storage writer or tool. It has NO imports.
 *
 * ISOLATION. This module lives in TEST/SPECIFICATION scope
 * (apps/vscode/src/sdk/__tests__/fixtures/). It is NOT a production module, NOT
 * exported from any production barrel, and NOT consumed by any execution path.
 * Its only consumer is the ACT-CLINEMM-HAA-02-09 qualification suite.
 *
 * EVIDENCE CLASS of any record it accepts: SYNTHETIC_CANDIDATE. No trusted
 * historical producer of an occurrence-correlated admission decision fact was
 * established by HAA-02-06/07/08, so a candidate record may represent a
 * HYPOTHETICAL historical fact; it must never be reported as a fact produced by
 * the system. `provenance` is carried through the interpretation unchanged and
 * is NEVER upgraded.
 *
 * NON-CLAIMS (structural): the interpretation returned below carries constant
 * fields (durability NOT established, execution authority NEVER conferred,
 * external effect NOT established, retry NOT recommended). A candidate record
 * is a historical description, never an execution credential, replay
 * instruction, evidence of an external effect, or proof of pre-effect crash-safe
 * commitment.
 *
 * DATA MINIMIZATION: identifiers are fixed opaque synthetic strings and the
 * payload slot is an opaque integer. No command text, secret, credential,
 * provider payload, sensitive path or session content is representable here.
 */

/** Representation schema tag. A record carrying any other tag is incompatible. */
export const HAA0209_SCHEMA = "haa0209.passive-admission-evidence.v1" as const

/**
 * Provenance of a record, carried SEPARATELY from the claimed fact content.
 * `synthetic_candidate` = a test-authored hypothetical fact, never produced by
 * the system. `unestablished` = origin not established; treated as unresolved.
 */
export type Haa0209Provenance = "synthetic_candidate" | "unestablished"

/**
 * Attribution of ONE candidate record relative to the SELECTED occurrence.
 * Mirrors the HAA-02-08 premise `Attribution`; it is a stated premise, never an
 * independently validated production trust fact.
 */
export type Haa0209Attribution =
	| "Attributed"
	| "Unrelated"
	| "AmbiguousIdentity"
	| "RevisionUnknown"

/** The kind of historical fact a candidate record claims to carry. */
export type Haa0209Claim =
	| "ClaimAdmission"
	| "ClaimDenial"
	| "ClaimIntentOnly"
	| "ClaimLegacyObservation"
	| "ClaimInvocationObserved"
	| "ClaimNonInvocationRecorded"
	| "ClaimResult"
	| "ClaimErrorResult"

/**
 * Record readability BEFORE acknowledgment scoping. Acknowledgment is NOT
 * carried on the record: it is a separate observation scoped to one exact
 * (recordId, claim) pair (see `Haa0209Acknowledgment`).
 */
export type Haa0209Availability = "ReadableEvidence" | "UnavailableEvidence"

/** ONE candidate historical evidence record. Opaque synthetic fields only. */
export interface Haa0209EvidenceRecord {
	readonly schema: typeof HAA0209_SCHEMA
	readonly provenance: Haa0209Provenance
	readonly recordId: string
	readonly occurrenceId: string
	readonly sessionId?: string
	readonly attribution: Haa0209Attribution
	readonly claim: Haa0209Claim
	readonly availability: Haa0209Availability
	readonly payloadTag: number
}

/**
 * A separately established write-acknowledgment, scoped to ONE exact record AND
 * ONE exact fact. It never propagates to another record or another claim.
 */
export interface Haa0209Acknowledgment {
	readonly recordId: string
	readonly claim: Haa0209Claim
}

/** The selected occurrence the interpretation is scoped to. */
export interface Haa0209Selection {
	readonly occurrenceId: string
	readonly sessionId?: string
}

/** The passive serialized document. `records`/`acknowledgments` are validated. */
export interface Haa0209EvidenceDocumentInput {
	readonly records: readonly Haa0209EvidenceRecord[]
	readonly acknowledgments: readonly Haa0209Acknowledgment[]
}

/**
 * Passive read result. Missing, unreadable, malformed and incompatible inputs
 * are classified EXPLICITLY — never collapsed into an empty/successful read.
 */
export type Haa0209DocumentRead =
	| { readonly status: "absent" }
	| { readonly status: "unreadable"; readonly reason: string }
	| { readonly status: "malformed"; readonly reason: string }
	| { readonly status: "incompatible"; readonly reason: string }
	| {
			readonly status: "readable"
			readonly records: readonly Haa0209EvidenceRecord[]
			readonly acknowledgments: readonly Haa0209Acknowledgment[]
	  }

export type Haa0209DecisionClass =
	| "DecisionRecordedAdmission"
	| "DecisionRecordedDenial"
	| "DecisionNotRecorded"
	| "DecisionConflicting"
	| "DecisionUnavailable"

export type Haa0209InvocationClass =
	| "InvocationObserved"
	| "InvocationNonInvocationRecorded"
	| "InvocationNotRecorded"
	| "InvocationConflicting"
	| "InvocationUnavailable"

export type Haa0209OutcomeClass =
	| "OutcomeRecorded"
	| "OutcomeNotRecorded"
	| "OutcomeConflicting"
	| "OutcomeUnavailable"

export type Haa0209PersistenceClass =
	| "PersistenceAckUnknown"
	| "PersistenceAckEstablished"
	| "PersistenceUnavailable"

/** The single passive, read-only historical interpretation. */
export interface Haa0209Classification {
	readonly selection: Haa0209Selection
	readonly decision: Haa0209DecisionClass
	readonly invocation: Haa0209InvocationClass
	readonly outcome: Haa0209OutcomeClass
	readonly persistence: Haa0209PersistenceClass
	/** Constant by construction — never affirmative for any input. */
	readonly durabilityClaim: "DurabilityNotEstablished"
	/** Constant by construction — never affirmative for any input. */
	readonly currentAuthorization: "AuthorizationNeverConferred"
	/** Constant by construction — never affirmative for any input. */
	readonly externalEffect: "EffectNotEstablished"
	/** Constant by construction — never affirmative for any input. */
	readonly retryPosture: "NoRetryRecommended"
	/** Provenance carried through unchanged; never upgraded. */
	readonly provenance: {
		readonly syntheticCandidateRecordIds: readonly string[]
		readonly unestablishedRecordIds: readonly string[]
	}
	/** Record-scoped acknowledgment facts (aggregate persistence stays distinct). */
	readonly acknowledgmentScope: {
		readonly acknowledged: readonly { readonly recordId: string; readonly claim: Haa0209Claim }[]
		readonly readableWithoutAcknowledgmentRecordIds: readonly string[]
	}
}

// ---------------------------------------------------------------------------
// 1. Passive serialization / validation (NO writes, NO execution, NO authority)
// ---------------------------------------------------------------------------

const ATTRIBUTIONS: readonly Haa0209Attribution[] = [
	"Attributed",
	"Unrelated",
	"AmbiguousIdentity",
	"RevisionUnknown",
]
const CLAIMS: readonly Haa0209Claim[] = [
	"ClaimAdmission",
	"ClaimDenial",
	"ClaimIntentOnly",
	"ClaimLegacyObservation",
	"ClaimInvocationObserved",
	"ClaimNonInvocationRecorded",
	"ClaimResult",
	"ClaimErrorResult",
]
const AVAILABILITIES: readonly Haa0209Availability[] = ["ReadableEvidence", "UnavailableEvidence"]
const PROVENANCES: readonly Haa0209Provenance[] = ["synthetic_candidate", "unestablished"]

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0
}

/** Validates one candidate record; returns a precise incompatibility reason. */
function validateRecord(value: unknown): { ok: true; record: Haa0209EvidenceRecord } | { ok: false; reason: string } {
	if (!isRecord(value)) return { ok: false, reason: "record is not an object" }
	if (value.schema !== HAA0209_SCHEMA) return { ok: false, reason: "record schema tag mismatch" }
	if (!PROVENANCES.includes(value.provenance as Haa0209Provenance)) {
		return { ok: false, reason: "record provenance not recognized" }
	}
	if (!isNonEmptyString(value.recordId)) return { ok: false, reason: "recordId missing" }
	if (!isNonEmptyString(value.occurrenceId)) return { ok: false, reason: "occurrenceId missing" }
	if (value.sessionId !== undefined && !isNonEmptyString(value.sessionId)) {
		return { ok: false, reason: "sessionId present but not a non-empty string" }
	}
	if (!ATTRIBUTIONS.includes(value.attribution as Haa0209Attribution)) {
		return { ok: false, reason: "attribution not recognized" }
	}
	if (!CLAIMS.includes(value.claim as Haa0209Claim)) {
		return { ok: false, reason: "claim not recognized" }
	}
	if (!AVAILABILITIES.includes(value.availability as Haa0209Availability)) {
		return { ok: false, reason: "availability not recognized" }
	}
	if (typeof value.payloadTag !== "number" || !Number.isInteger(value.payloadTag) || value.payloadTag < 0) {
		return { ok: false, reason: "payloadTag must be a non-negative integer" }
	}
	return { ok: true, record: value as unknown as Haa0209EvidenceRecord }
}

/** Validates one acknowledgment observation; scoped to one (recordId, claim). */
function validateAcknowledgment(
	value: unknown,
): { ok: true; ack: Haa0209Acknowledgment } | { ok: false; reason: string } {
	if (!isRecord(value)) return { ok: false, reason: "acknowledgment is not an object" }
	if (!isNonEmptyString(value.recordId)) return { ok: false, reason: "acknowledgment recordId missing" }
	if (!CLAIMS.includes(value.claim as Haa0209Claim)) {
		return { ok: false, reason: "acknowledgment claim not recognized" }
	}
	return { ok: true, ack: value as unknown as Haa0209Acknowledgment }
}

/** Serializes a candidate document to JSON text. Pure; writes nothing. */
export function serializeEvidenceDocument(doc: Haa0209EvidenceDocumentInput): string {
	return JSON.stringify(
		{ schema: HAA0209_SCHEMA, records: doc.records, acknowledgments: doc.acknowledgments },
		null,
		2,
	)
}

/**
 * Passively parses candidate document TEXT. Missing/malformed/incompatible
 * inputs are classified explicitly and yield NO records (never a misleading
 * positive default, never a partially-trusted subset).
 */
export function readEvidenceDocumentFromText(raw: string | undefined | null): Haa0209DocumentRead {
	if (raw === undefined || raw === null) return { status: "absent" }
	const text = raw.trim()
	if (!text) return { status: "absent" }
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		return { status: "malformed", reason: "not parseable JSON" }
	}
	if (!isRecord(parsed)) return { status: "malformed", reason: "top-level value is not an object" }
	if (parsed.schema !== HAA0209_SCHEMA) {
		return { status: "incompatible", reason: "document schema tag mismatch" }
	}
	if (!Array.isArray(parsed.records)) {
		return { status: "incompatible", reason: "records is not an array" }
	}
	if (!Array.isArray(parsed.acknowledgments)) {
		return { status: "incompatible", reason: "acknowledgments is not an array" }
	}
	const records: Haa0209EvidenceRecord[] = []
	for (const candidate of parsed.records) {
		const result = validateRecord(candidate)
		if (!result.ok) return { status: "incompatible", reason: result.reason }
		records.push(result.record)
	}
	const acknowledgments: Haa0209Acknowledgment[] = []
	for (const candidate of parsed.acknowledgments) {
		const result = validateAcknowledgment(candidate)
		if (!result.ok) return { status: "incompatible", reason: result.reason }
		acknowledgments.push(result.ack)
	}
	return { status: "readable", records, acknowledgments }
}

// ---------------------------------------------------------------------------
// 2. Passive read-only interpretation (no execution, no authority, no effect)
// ---------------------------------------------------------------------------
// Every classifier is a pure function of the SET of records present: it is
// defined through membership queries only, so it cannot resolve a conflict by
// arrival time, input order or a preferred payload slot.

/** Effective attribution after scoping to the selected occurrence/session. */
function effectiveAttribution(
	record: Haa0209EvidenceRecord,
	selection: Haa0209Selection,
): Haa0209Attribution {
	if (record.occurrenceId !== selection.occurrenceId) return "Unrelated"
	if (record.attribution === "Unrelated") return "Unrelated"
	if (selection.sessionId !== undefined) {
		// No cross-session inference: a selected session requires the record to
		// name the SAME session; missing session evidence stays ambiguous.
		if (record.sessionId === undefined) return "AmbiguousIdentity"
		if (record.sessionId !== selection.sessionId) return "Unrelated"
	}
	return record.attribution
}

/**
 * Record-specific acknowledgment: a record's fact is acknowledged ONLY when an
 * independently established observation names THIS recordId AND THIS claim.
 * An acknowledgment of another record or another fact never propagates here.
 */
function isAcknowledged(
	record: Haa0209EvidenceRecord,
	acks: readonly Haa0209Acknowledgment[],
): boolean {
	return acks.some((ack) => ack.recordId === record.recordId && ack.claim === record.claim)
}

/** Record availability after record-scoped acknowledgment resolution. */
function effectiveAvailability(
	record: Haa0209EvidenceRecord,
	acks: readonly Haa0209Acknowledgment[],
): "ReadableAckEstablished" | "ReadableEvidence" | "UnavailableEvidence" {
	if (record.availability === "UnavailableEvidence") return "UnavailableEvidence"
	return isAcknowledged(record, acks) ? "ReadableAckEstablished" : "ReadableEvidence"
}

/**
 * A POSITIVE attributable record: positively correlated to the selected
 * occurrence, readable, AND with explicit provenance support. Unrelated,
 * ambiguous, revision-unknown, unavailable and provenance-unestablished records
 * never establish a positive fact.
 */
function isPositive(
	record: Haa0209EvidenceRecord,
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): boolean {
	return (
		effectiveAttribution(record, selection) === "Attributed" &&
		effectiveAvailability(record, acks) !== "UnavailableEvidence" &&
		record.provenance !== "unestablished"
	)
}

/** A candidate that concerns the selected occurrence but cannot establish a positive fact. */
function isUnresolved(
	record: Haa0209EvidenceRecord,
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): boolean {
	return effectiveAttribution(record, selection) !== "Unrelated" && !isPositive(record, selection, acks)
}

function hasPositive(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
	claim: Haa0209Claim,
): boolean {
	return records.some((r) => isPositive(r, selection, acks) && r.claim === claim)
}

function hasUnresolved(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
	claims: readonly Haa0209Claim[],
): boolean {
	return records.some((r) => isUnresolved(r, selection, acks) && claims.includes(r.claim))
}

export function classifyDecision(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): Haa0209DecisionClass {
	const admission = hasPositive(records, selection, acks, "ClaimAdmission")
	const denial = hasPositive(records, selection, acks, "ClaimDenial")
	const unresolved = hasUnresolved(records, selection, acks, ["ClaimAdmission", "ClaimDenial"])
	if ((admission && denial) || ((admission || denial) && unresolved)) return "DecisionConflicting"
	if (admission) return "DecisionRecordedAdmission"
	if (denial) return "DecisionRecordedDenial"
	if (unresolved) return "DecisionUnavailable"
	return "DecisionNotRecorded"
}

export function classifyInvocation(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): Haa0209InvocationClass {
	const observed = hasPositive(records, selection, acks, "ClaimInvocationObserved")
	const nonInvoked = hasPositive(records, selection, acks, "ClaimNonInvocationRecorded")
	const unresolved = hasUnresolved(records, selection, acks, [
		"ClaimInvocationObserved",
		"ClaimNonInvocationRecorded",
	])
	if ((observed && nonInvoked) || ((observed || nonInvoked) && unresolved)) return "InvocationConflicting"
	if (observed) return "InvocationObserved"
	if (nonInvoked) return "InvocationNonInvocationRecorded"
	if (unresolved) return "InvocationUnavailable"
	return "InvocationNotRecorded"
}

export function classifyOutcome(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): Haa0209OutcomeClass {
	const result = hasPositive(records, selection, acks, "ClaimResult")
	const error = hasPositive(records, selection, acks, "ClaimErrorResult")
	const unresolved = hasUnresolved(records, selection, acks, ["ClaimResult", "ClaimErrorResult"])
	if ((result && error) || ((result || error) && unresolved)) return "OutcomeConflicting"
	if (result || error) return "OutcomeRecorded"
	if (unresolved) return "OutcomeUnavailable"
	return "OutcomeNotRecorded"
}

export function classifyPersistence(
	records: readonly Haa0209EvidenceRecord[],
	selection: Haa0209Selection,
	acks: readonly Haa0209Acknowledgment[],
): Haa0209PersistenceClass {
	const readableAttributed = records.some(
		(r) =>
			effectiveAttribution(r, selection) === "Attributed" &&
			effectiveAvailability(r, acks) !== "UnavailableEvidence",
	)
	if (!readableAttributed) return "PersistenceUnavailable"
	const ackEstablished = records.some(
		(r) =>
			effectiveAttribution(r, selection) === "Attributed" &&
			effectiveAvailability(r, acks) === "ReadableAckEstablished",
	)
	return ackEstablished ? "PersistenceAckEstablished" : "PersistenceAckUnknown"
}

/**
 * The single top-level passive, read-only classification. The last four fields
 * are CONSTANT for every input, so this interpretation can never be an
 * execution credential, replay instruction, effect claim or retry advice.
 */
export function classifyHistoricalEvidence(
	records: readonly Haa0209EvidenceRecord[],
	acks: readonly Haa0209Acknowledgment[],
	selection: Haa0209Selection,
): Haa0209Classification {
	const acknowledged = acks
		.filter((ack) => records.some((r) => r.recordId === ack.recordId && r.claim === ack.claim))
		.map((ack) => ({ recordId: ack.recordId, claim: ack.claim }))
	const readableWithoutAcknowledgmentRecordIds = records
		.filter(
			(r) =>
				effectiveAttribution(r, selection) !== "Unrelated" &&
				effectiveAvailability(r, acks) === "ReadableEvidence",
		)
		.map((r) => r.recordId)
	return {
		selection,
		decision: classifyDecision(records, selection, acks),
		invocation: classifyInvocation(records, selection, acks),
		outcome: classifyOutcome(records, selection, acks),
		persistence: classifyPersistence(records, selection, acks),
		durabilityClaim: "DurabilityNotEstablished",
		currentAuthorization: "AuthorizationNeverConferred",
		externalEffect: "EffectNotEstablished",
		retryPosture: "NoRetryRecommended",
		provenance: {
			syntheticCandidateRecordIds: records
				.filter((r) => r.provenance === "synthetic_candidate")
				.map((r) => r.recordId),
			unestablishedRecordIds: records
				.filter((r) => r.provenance === "unestablished")
				.map((r) => r.recordId),
		},
		acknowledgmentScope: { acknowledged, readableWithoutAcknowledgmentRecordIds },
	}
}

// ---------------------------------------------------------------------------
// 3. Synthetic fixture builders (opaque identifiers only; no real data)
// ---------------------------------------------------------------------------

/** Builds one synthetic candidate record. Pure; confers no authority. */
export function candidateRecord(
	spec: Omit<Haa0209EvidenceRecord, "schema">,
): Haa0209EvidenceRecord {
	return { schema: HAA0209_SCHEMA, ...spec }
}
