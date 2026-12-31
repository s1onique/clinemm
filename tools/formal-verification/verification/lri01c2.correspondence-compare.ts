/**
 * ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
 * W2d — STRICT CORRESPONDENCE COMPARATOR over the FROZEN 49-key roster.
 *
 * It compares the compiled-oracle EXPECTED records with the independently
 * collected OBSERVED records and enforces the frozen normative rules:
 *
 *   N1  exact set equality on caseKey (no missing / extra / duplicate)
 *   N2  no normalization beyond the frozen list (a failing value is never
 *       normalized away; the comparator only ignores a transport envelope key
 *       the frozen rules name)
 *   N3  oracle input discipline (the comparator never rewrites an input)
 *   N4  no mirror implementation (the comparator never computes a decision)
 *   N5  honest evidence classification (an evidenceClass must be from the
 *       frozen closed set and must be stated, never inferred)
 *
 * It REFUSES: a missing/duplicate/extra key, a missing required field, an
 * unknown or mismatched field type, an inconsistent identity, a stale or
 * foreign source/harness/roster digest, a fabricated/unknown provenance, an
 * incomparable row and an UNEXECUTED observation. Explicit `null` and `false`
 * are DISTINCT from missing.
 *
 * The comparator never converts a failure into a success and never invents a
 * boolean.
 */

import { readFileSync } from "node:fs"
import {
	OPAQUE_INCARNATION_EVIDENCE_KEYS,
	OPAQUE_INCARNATION_OUTCOME_FIELDS,
	type CaseContractEntry,
	type EvidenceSpec,
	assertCaseContractBoundToRoster,
	contractIndex,
	frozenProseOf,
	requiredOutcomeFieldsOf,
} from "./lri01c2c2.case-contract"
import {
	FROZEN_CORRESPONDENCE_SHA256,
	type FrozenRoster,
	type FrozenRosterRow,
	extractFrozenRoster,
} from "./lri01c2.correspondence-roster"

/** The closed evidence-class vocabulary (N5). */
export const FROZEN_EVIDENCE_CLASSES = [
	"REAL_FS",
	"REAL_PROC",
	"REAL_TRANSPORT",
	"REAL_PRODUCTION_SEAM",
	"SYNTHETIC_REAL",
] as const

export type EvidenceClass = (typeof FROZEN_EVIDENCE_CLASSES)[number]

/** The closed outcome field vocabulary, with its frozen type. */
export const FROZEN_OUTCOME_TYPES = {
	result: "enum:success|failure",
	failureKind: "string|null",
	selectedIdentity: "string|null",
	echoedIdentity: "string|null",
	payloadPresent: "boolean",
	projection: "object|null",
	sessionBound: "boolean|null",
	published: "boolean|null",
	completeness: "enum:complete|truncated|null",
	settlement: "enum:settled|expired|null",
	// FROZEN F07: the frozen closed outcome table names these two object fields
	// as "independently observed, C06 only". They are NOT nullable.
	protectedStateBefore: "object",
	protectedStateAfter: "object",
	artifactFootprint: "object|null",
} as const

export type OutcomeFieldName = keyof typeof FROZEN_OUTCOME_TYPES

/** One normalized correspondence row, on either side. */
export interface CorrespondenceRow {
	schemaVersion: string
	caseKey: string
	side: "expected" | "observed"
	evidenceClass: EvidenceClass
	/**
	 * FROZEN record shape: the F rows this key exercises. Bound to the roster.
	 */
	fIds: readonly string[]
	/** FROZEN record shape: the mutant discriminators. Bound to the roster. */
	mutantKeys: readonly string[]
	/**
	 * FROZEN record shape: the scenario input facts ONLY (N3 — never a model
	 * output, never an expected production response). Bound to the roster by a
	 * digest of the frozen input-facts prose.
	 */
	input: {
		scenarioKey: string
		inputFactsDigest: string
	}
	/** Closed outcome fields. A field absent from the object was NOT observed. */
	outcome: Record<string, unknown>
	/**
	 * Typed CASE-SPECIFIC evidence for the frozen prose obligations that the
	 * closed outcome schema has no field for (counts, sentinels, route/connection
	 * identity, permission outcome, lifetime/handle facts). Closed per case.
	 */
	caseEvidence: Record<string, unknown>
	/** Identity of the artifact that produced this row. */
	provenance: {
		collector: string
		runtimeClass: string
		commandArgv: readonly string[]
		sourceDigest: string
		rosterDigest: string
		harnessDigest: string
		/** The compiled-oracle (expected) or collector (observed) artifact digest. */
		artifactDigest: string
	}
}

/**
 * The admission route. A comparator-control fixture is NEVER
 * qualification evidence, and a qualification row is NEVER a control fixture.
 */
export type AdmissionRoute = "QUALIFICATION" | "COMPARATOR_CONTROL"

/**
 * W1b.1 — THE TRUSTED SUBJECT. Every field is REQUIRED: the qualification
 * entrypoint has no optional load-bearing binding. The values are derived from
 * the actual admitted source/runner manifests, never from a row's own claim.
 */
export interface RequiredSubject {
	/** Whole-file source-closure digest of the admitted subject. */
	sourceDigest: string
	/** The frozen roster document sha256 (the hash anchor). */
	rosterDigest: string
	/** Model + executable harness digest that entered execution. */
	harnessDigest: string
	/** Compiled-oracle artifact digest (expected side). */
	oracleArtifactDigest: string
	/** Production collector artifact digest (observed side). */
	collectorArtifactDigest: string
	/** Compiled-oracle collector identity (expected side). */
	oracleCollector: string
	/** Production collector identity (observed side). */
	productionCollector: string
	/** The actual admitted compiled-oracle invocation argv (expected side). */
	oracleInvocation: readonly string[]
	/** The actual admitted production-collector invocation argv (observed side). */
	collectorInvocation: readonly string[]
	/** The closed admitted runtime classes for the observed side. */
	admittedRuntimeClasses: readonly string[]
	/** The explicit admission route. */
	route: AdmissionRoute
}

/** The context every validation and comparison is bound to. */
export interface QualificationContext {
	readonly roster: FrozenRoster
	readonly contract: ReadonlyMap<string, CaseContractEntry>
	readonly subject: RequiredSubject
}

export class CorrespondenceRefusal extends Error {
	constructor(message: string) {
		super(message)
		this.name = "CorrespondenceRefusal"
	}
}

/** The frozen envelope key removed by N2 normalization ONLY. */
const FROZEN_ENVELOPE_KEY = "observedVia"

/** True when a value is a plain object (not null, not an array). */
function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * N2 — normalize ONLY the frozen transport envelope key.
 *
 * Nothing else is removed. A failing value, an identity, a failure kind, a
 * payload presence, a session relation, an ownership bit, a bound/settlement
 * value and protected-state differences are PRESERVED.
 */
export function normalizeFrozen(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => normalizeFrozen(item))
	}
	if (isPlainObject(value)) {
		const out: Record<string, unknown> = {}
		for (const key of Object.keys(value).sort()) {
			if (key === FROZEN_ENVELOPE_KEY) {
				continue
			}
			out[key] = normalizeFrozen(value[key])
		}
		return out
	}
	return value
}

/**
 * N2 — DECLARED opaque-incarnation identity renaming, applied at COMPARISON time
 * only.
 *
 * The declared identity slots (see `OPAQUE_INCARNATION_*` in the case contract)
 * carry an opaque incarnation token: the frozen model renders its own SYNTHETIC
 * label, a real production observation carries the real random id. The frozen
 * semantics of those slots is the IDENTITY RELATION (which slots are the same
 * incarnation), not the literal token.
 *
 * The renaming here is BIJECTIVE within one row: the first distinct token seen
 * becomes `#id1`, the next `#id2`, and so on, in a deterministic field order.
 * Distinct tokens therefore stay distinct, so an asserted difference is still a
 * difference, and an asserted equality is still an equality. `null` is never
 * renamed. The rows themselves are NOT modified — the raw observed token stays
 * in the row (and in the collector note); only the comparison uses the slots.
 */
export function canonicalizeOpaqueIncarnations(
	row: CorrespondenceRow,
): CorrespondenceRow {
	const slots = new Map<string, string>()
	const rename = (value: unknown): unknown => {
		if (typeof value !== "string" || value.length === 0) {
			return value
		}
		const existing = slots.get(value)
		if (existing !== undefined) {
			return existing
		}
		const slot = `#id${slots.size + 1}`
		slots.set(value, slot)
		return slot
	}
	const outcome: Record<string, unknown> = { ...row.outcome }
	for (const field of OPAQUE_INCARNATION_OUTCOME_FIELDS) {
		if (Object.prototype.hasOwnProperty.call(outcome, field)) {
			outcome[field] = rename(outcome[field])
		}
	}
	const caseEvidence: Record<string, unknown> = { ...(row.caseEvidence ?? {}) }
	for (const key of OPAQUE_INCARNATION_EVIDENCE_KEYS) {
		if (Object.prototype.hasOwnProperty.call(caseEvidence, key)) {
			caseEvidence[key] = rename(caseEvidence[key])
		}
	}
	return { ...row, outcome, caseEvidence }
}

/** Validate ONE closed outcome field's type. Returns an error string or undefined. */
function outcomeFieldTypeError(name: string, value: unknown): string | undefined {
	const spec = FROZEN_OUTCOME_TYPES[name as OutcomeFieldName]
	if (spec === undefined) {
		return `unknown outcome field ${name}`
	}
	if (spec === "boolean") {
		return typeof value === "boolean" ? undefined : `${name} must be boolean, got ${typeof value}`
	}
	if (spec.startsWith("enum:")) {
		const allowed = spec.slice("enum:".length).split("|")
		if (typeof value !== "string") {
			return `${name} must be one of ${allowed.join("/")}, got ${typeof value}`
		}
		return allowed.includes(value) ? undefined : `${name} must be one of ${allowed.join("/")}, got ${value}`
	}
	if (spec === "string|null") {
		return value === null || typeof value === "string" ? undefined : `${name} must be string|null`
	}
	if (spec === "boolean|null") {
		return value === null || typeof value === "boolean" ? undefined : `${name} must be boolean|null`
	}
	if (spec === "object|null") {
		return value === null || isPlainObject(value) ? undefined : `${name} must be object|null`
	}
	return undefined
}

/** True when a value is a non-blank string. */
function isNonBlankString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0
}

/** Stable JSON for deep-equality comparison of frozen structures. */
function stableJson(value: unknown): string {
	return JSON.stringify(normalizeFrozen(value))
}

/** The frozen protected-state structure (frozen model `ProtectedState`). */
const PROTECTED_STATE_FIELDS = ["taskState", "approvalState", "mutationState"] as const

/**
 * W1b.4 — validate the frozen `protectedStateBefore` / `protectedStateAfter`
 * structure. The frozen outcome table types them `object` and states they are
 * independently observed; an empty placeholder is NOT a valid observation.
 */
function protectedStateError(name: string, value: unknown): string | undefined {
	if (!isPlainObject(value)) {
		return `${name} must be a plain object, got ${typeof value}`
	}
	const keys = Object.keys(value)
	if (keys.length === 0) {
		return `${name} is an empty placeholder (not an independent observation)`
	}
	for (const field of PROTECTED_STATE_FIELDS) {
		if (!Object.prototype.hasOwnProperty.call(value, field)) {
			return `${name} is missing the required frozen protected-state fact ${field}`
		}
		if (!isNonBlankString(value[field])) {
			return `${name}.${field} must be a non-blank string`
		}
	}
	for (const key of keys) {
		if (!(PROTECTED_STATE_FIELDS as readonly string[]).includes(key)) {
			return `${name} carries an inappropriate field ${key}`
		}
	}
	return undefined
}

/** The frozen `artifactFootprint` shape named in the frozen outcome table. */
const ARTIFACT_FOOTPRINT_FIELDS = ["transportDirCreated", "registrationPublished"] as const

function artifactFootprintError(name: string, value: unknown): string | undefined {
	if (value === null) {
		return undefined
	}
	if (!isPlainObject(value)) {
		return `${name} must be object|null`
	}
	for (const field of ARTIFACT_FOOTPRINT_FIELDS) {
		if (!Object.prototype.hasOwnProperty.call(value, field)) {
			return `${name} is missing the frozen fact ${field}`
		}
		if (typeof value[field] !== "boolean") {
			return `${name}.${field} must be boolean`
		}
	}
	for (const key of Object.keys(value)) {
		if (!(ARTIFACT_FOOTPRINT_FIELDS as readonly string[]).includes(key)) {
			return `${name} carries an unknown fact ${key}`
		}
	}
	return undefined
}

/** Validate ONE typed case-evidence observation against its frozen spec. */
function evidenceSpecError(
	spec: EvidenceSpec,
	value: unknown,
	evidence: Record<string, unknown>,
): string | undefined {
	if (spec.type === "string" && typeof value !== "string") {
		return `caseEvidence.${spec.key} must be string, got ${typeof value}`
	}
	if (spec.type === "number" && (typeof value !== "number" || !Number.isFinite(value))) {
		return `caseEvidence.${spec.key} must be a finite number, got ${typeof value}`
	}
	if (spec.type === "boolean" && typeof value !== "boolean") {
		return `caseEvidence.${spec.key} must be boolean, got ${typeof value}`
	}
	if (spec.type === "object" && !isPlainObject(value)) {
		return `caseEvidence.${spec.key} must be an object`
	}
	if (spec.type === "string" && typeof value === "string" && value.trim().length === 0) {
		return `caseEvidence.${spec.key} is an empty string (not an observation)`
	}
	if (spec.equals !== undefined && stableJson(value) !== stableJson(spec.equals)) {
		return `caseEvidence.${spec.key} must equal ${JSON.stringify(spec.equals)}, observed ${JSON.stringify(value)}`
	}
	if (spec.gt !== undefined && typeof value === "number" && !(value > spec.gt)) {
		return `caseEvidence.${spec.key} must be > ${spec.gt}, observed ${value}`
	}
	if (spec.lteKey !== undefined && typeof value === "number") {
		const other = evidence[spec.lteKey]
		if (typeof other !== "number") {
			return `caseEvidence.${spec.key} declares a relation to ${spec.lteKey}, which is not a number`
		}
		if (!(value <= other)) {
			return `caseEvidence.${spec.key} (${value}) must be <= ${spec.lteKey} (${other})`
		}
	}
	return undefined
}

/** The frozen expectations for one row, resolved from the immutable roster. */
interface FrozenExpectation {
	readonly row: FrozenRosterRow
	readonly entry: CaseContractEntry
	readonly inputFactsDigest: string
}

function sha256Hex(text: string): string {
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(text)
	return hasher.digest("hex")
}

/** Resolve the frozen expectation for a case key, refusing an unknown key. */
function expectationFor(context: QualificationContext, caseKey: string): FrozenExpectation {
	const row = context.roster.rows.find((candidate) => candidate.caseKey === caseKey)
	if (row === undefined) {
		throw new CorrespondenceRefusal(`row ${caseKey} is not a frozen roster key (extra key)`)
	}
	const entry = context.contract.get(caseKey)
	if (entry === undefined) {
		throw new CorrespondenceRefusal(`row ${caseKey} has no frozen case-contract entry`)
	}
	return { row, entry, inputFactsDigest: sha256Hex(row.inputFacts) }
}

/**
 * W1b.1 — validate the row's PROVENANCE against the trusted subject.
 *
 * A row's own self-declared digest is never trusted: BOTH sides must match the
 * admitted subject's identities. The compiled oracle and the production
 * collector are DISTINCT identities and are never conflated.
 */
function provenanceError(
	row: CorrespondenceRow,
	context: QualificationContext,
): string | undefined {
	const subject = context.subject
	const provenance = row.provenance
	if (!isPlainObject(provenance)) {
		return "provenance is missing"
	}
	for (const [name, value] of Object.entries(provenance)) {
		if (typeof value === "string" && value.trim().length === 0) {
			return `provenance.${name} is empty (fabricated/unknown)`
		}
	}
	for (const required of [
		"collector",
		"runtimeClass",
		"sourceDigest",
		"rosterDigest",
		"harnessDigest",
		"artifactDigest",
	]) {
		if (!isNonBlankString((provenance as Record<string, unknown>)[required])) {
			return `provenance.${required} is missing or blank (required binding)`
		}
	}
	if (!Array.isArray(provenance.commandArgv) || provenance.commandArgv.length === 0) {
		return "provenance.commandArgv is missing the real command"
	}
	for (const token of provenance.commandArgv) {
		if (!isNonBlankString(token)) {
			return "provenance.commandArgv carries a blank token"
		}
	}
	if (subject.route === "QUALIFICATION") {
		for (const value of [provenance.collector, provenance.runtimeClass]) {
			if (value.toUpperCase().includes("COMPARATOR_CONTROL")) {
				return `control-labelled provenance (${value}) cannot be admitted as real qualification evidence`
			}
		}
	}
	// Trusted subject binding — the admitted subject, NOT merely agreement.
	if (provenance.sourceDigest !== subject.sourceDigest) {
		return `sourceDigest ${provenance.sourceDigest} is not the admitted subject ${subject.sourceDigest}`
	}
	if (provenance.rosterDigest !== subject.rosterDigest) {
		return `rosterDigest ${provenance.rosterDigest} is not the frozen roster ${subject.rosterDigest}`
	}
	if (provenance.harnessDigest !== subject.harnessDigest) {
		return `harnessDigest ${provenance.harnessDigest} is not the admitted harness ${subject.harnessDigest}`
	}
	if (row.side === "expected") {
		if (provenance.collector !== subject.oracleCollector) {
			return `expected collector ${provenance.collector} is not the compiled oracle ${subject.oracleCollector}`
		}
		if (provenance.artifactDigest !== subject.oracleArtifactDigest) {
			return "expected artifactDigest is not the verified compiled oracle artifact"
		}
		if (stableJson(provenance.commandArgv) !== stableJson(subject.oracleInvocation)) {
			return `expected invocation ${JSON.stringify(provenance.commandArgv)} is not the admitted oracle invocation`
		}
	} else {
		if (provenance.collector !== subject.productionCollector) {
			return `observed collector ${provenance.collector} is not the admitted production collector ${subject.productionCollector}`
		}
		if (provenance.artifactDigest !== subject.collectorArtifactDigest) {
			return "observed artifactDigest is not the admitted collector artifact"
		}
		if (!subject.admittedRuntimeClasses.includes(provenance.runtimeClass)) {
			return `observed runtimeClass ${provenance.runtimeClass} is not an admitted runtime class`
		}
		if (stableJson(provenance.commandArgv) !== stableJson(subject.collectorInvocation)) {
			return `observed invocation ${JSON.stringify(provenance.commandArgv)} is not the admitted collector invocation`
		}
	}
	return undefined
}

/**
 * Validate ONE row against the frozen roster, the frozen per-case contract and
 * the trusted subject. Throws CorrespondenceRefusal on ANY defect.
 *
 * The W1b repair. It refuses: an unknown/extra key, a missing or extra closed
 * outcome field, a missing REQUIRED per-case field, a wrong type, an empty
 * placeholder, an incoherent result/failure pair, a missing required typed
 * case-evidence fact, a wrong F/M/input binding, a malformed protected state and
 * any provenance that is not the admitted subject.
 */
export function validateRow(row: CorrespondenceRow, context: QualificationContext): void {
	if (row.schemaVersion !== "lri01.c2.correspondence/1") {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: unexpected schemaVersion ${JSON.stringify(row.schemaVersion)}`,
		)
	}
	if (row.side !== "expected" && row.side !== "observed") {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: side ${JSON.stringify(row.side)} is not expected|observed`,
		)
	}
	const expectation = expectationFor(context, row.caseKey)
	const { entry, row: frozen } = expectation
	if (!(FROZEN_EVIDENCE_CLASSES as readonly string[]).includes(row.evidenceClass)) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: evidenceClass ${JSON.stringify(row.evidenceClass)} is not in the frozen closed set`,
		)
	}
	const provenance = provenanceError(row, context)
	if (provenance !== undefined) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: ${provenance}`)
	}
	// ---- frozen F/M binding ------------------------------------------------
	if (stableJson([...row.fIds]) !== stableJson([...frozen.fIds])) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: fIds ${JSON.stringify(row.fIds)} is not the frozen F binding ${JSON.stringify(frozen.fIds)}`,
		)
	}
	if (stableJson([...row.mutantKeys]) !== stableJson([...frozen.mutantKeys])) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: mutantKeys ${JSON.stringify(row.mutantKeys)} is not the frozen discriminator binding ${JSON.stringify(frozen.mutantKeys)}`,
		)
	}
	// ---- frozen INPUT binding (N3) ----------------------------------------
	if (!isPlainObject(row.input)) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: input is missing the scenario input facts`)
	}
	if (row.input.scenarioKey !== row.caseKey) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: input.scenarioKey ${JSON.stringify(row.input.scenarioKey)} is not this case`,
		)
	}
	if (row.input.inputFactsDigest !== expectation.inputFactsDigest) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: input.inputFactsDigest is not the frozen input facts`,
		)
	}
	// ---- closed outcome schema --------------------------------------------
	const outcome = row.outcome
	if (!isPlainObject(outcome)) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: outcome is missing`)
	}
	for (const [name, value] of Object.entries(outcome)) {
		const error = outcomeFieldTypeError(name, value)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	if (Object.prototype.hasOwnProperty.call(outcome, "protectedStateBefore")) {
		const error = protectedStateError("protectedStateBefore", outcome.protectedStateBefore)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	if (Object.prototype.hasOwnProperty.call(outcome, "protectedStateAfter")) {
		const error = protectedStateError("protectedStateAfter", outcome.protectedStateAfter)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	if (Object.prototype.hasOwnProperty.call(outcome, "artifactFootprint")) {
		const error = artifactFootprintError("artifactFootprint", outcome.artifactFootprint)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	// ---- REQUIRED per-case outcome fields (W1b.2) -------------------------
	//
	// The old comparator checked only the fields that happened to be present, so
	// two equally incomplete records agreed. The exact required set for this key
	// is DERIVED from the frozen contract, and the closed outcome schema means no
	// OTHER field is admissible either.
	const required = requiredOutcomeFieldsOf(entry)
	for (const field of required) {
		if (!Object.prototype.hasOwnProperty.call(outcome, field)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: required frozen outcome field ${field} is MISSING`,
			)
		}
	}
	// REQUIRED vs ALLOWED (the distinction that keeps the check honest in BOTH
	// directions): the CONTRACT-derived set is what this key MUST carry; the
	// FROZEN CLOSED OUTCOME SCHEMA is what any key MAY carry. The frozen
	// harness renders the full closed ProbeOutcome field set uniformly for
	// every probe row (verified against the actual compiled oracle output),
	// so a closed-schema field this key does not require is admissible, while
	// a field OUTSIDE the frozen closed schema is not.
	for (const name of Object.keys(outcome)) {
		if (!Object.prototype.hasOwnProperty.call(FROZEN_OUTCOME_TYPES, name)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: outcome field ${name} is not in the frozen closed outcome schema`,
			)
		}
	}
	// ---- declared outcome relations ---------------------------------------
	for (const literal of entry.outcomeLiterals) {
		const observed = outcome[literal.field]
		if (stableJson(observed) !== stableJson(literal.value)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: outcome ${literal.field} must be ${JSON.stringify(literal.value)}, observed ${JSON.stringify(observed)}`,
			)
		}
	}
	for (const equality of entry.outcomeFieldEqualities) {
		const left = outcome[equality.left]
		const right = outcome[equality.right]
		if (stableJson(left) !== stableJson(right)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: outcome ${equality.left} != ${equality.right}`,
			)
		}
		// F07: two INDEPENDENT observations. Copying one snapshot OBJECT into both
		// slots is refused. (An equality between two identical primitives — e.g.
		// the same identity string — is a legitimate declared relation.)
		if (isPlainObject(left) && left === right) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: outcome ${equality.left}/${equality.right} are the SAME snapshot, not independent observations`,
			)
		}
	}
	// ---- result/failure coherence -----------------------------------------
	if (Object.prototype.hasOwnProperty.call(outcome, "result")) {
		const isSuccess = outcome.result === "success"
		const hasKind = Object.prototype.hasOwnProperty.call(outcome, "failureKind")
		if (isSuccess && hasKind && outcome.failureKind !== null) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: result=success but failureKind=${JSON.stringify(outcome.failureKind)} (must be null)`,
			)
		}
		if (!isSuccess && hasKind && outcome.failureKind === null) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: result=failure but failureKind is null`)
		}
	}
	// ---- typed case evidence (W1b.3, closed per case) ---------------------
	const evidence = row.caseEvidence
	if (!isPlainObject(evidence)) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: caseEvidence is missing`)
	}
	const declared = new Map(entry.evidence.map((spec) => [spec.key, spec]))
	for (const name of Object.keys(evidence)) {
		if (!declared.has(name)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: caseEvidence.${name} is not a frozen obligation for this case`,
			)
		}
	}
	for (const spec of entry.evidence) {
		if (!Object.prototype.hasOwnProperty.call(evidence, spec.key)) {
			throw new CorrespondenceRefusal(
				`row ${row.caseKey}: required frozen evidence caseEvidence.${spec.key} is MISSING`,
			)
		}
		const error = evidenceSpecError(spec, evidence[spec.key], evidence)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	// ---- an observation must actually have been executed -------------------
	if (required.length === 0 && entry.evidence.length === 0) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: UNEXECUTED observation (the frozen contract requires no evidence at all)`,
		)
	}
}
/** The exact comparison of ONE expected/observed pair. */
export function comparePair(
	expected: CorrespondenceRow,
	observed: CorrespondenceRow,
): { agreed: boolean; reason?: string } {

	const expectedOutcome = normalizeFrozen(expected.outcome) as Record<string, unknown>
	const observedOutcome = normalizeFrozen(observed.outcome) as Record<string, unknown>
	const names = new Set([...Object.keys(expectedOutcome), ...Object.keys(observedOutcome)])
	for (const name of [...names].sort()) {
		const inExpected = Object.prototype.hasOwnProperty.call(expectedOutcome, name)
		const inObserved = Object.prototype.hasOwnProperty.call(observedOutcome, name)
		if (inExpected !== inObserved) {
			return {
				agreed: false,
				reason: `field ${name} present on only one side (expected=${inExpected}, observed=${inObserved})`,
			}
		}
		// Explicit null/false are DISTINCT from missing: they must compare equal.
		const a = expectedOutcome[name]
		const b = observedOutcome[name]
		if (JSON.stringify(normalizeFrozen(a)) !== JSON.stringify(normalizeFrozen(b))) {
			return {
				agreed: false,
				reason: `field ${name} differs: expected=${JSON.stringify(a)} observed=${JSON.stringify(b)}`,
			}
		}
	}
	// W1b.3 — the typed case-specific evidence (the frozen prose obligations) is
	// compared too. It is NOT metadata: it is required evidence.
	const expectedEvidence = normalizeFrozen(expected.caseEvidence ?? {}) as Record<string, unknown>
	const observedEvidence = normalizeFrozen(observed.caseEvidence ?? {}) as Record<string, unknown>
	const evidenceNames = new Set([...Object.keys(expectedEvidence), ...Object.keys(observedEvidence)])
	for (const name of [...evidenceNames].sort()) {
		const a = expectedEvidence[name]
		const b = observedEvidence[name]
		if (JSON.stringify(a) !== JSON.stringify(b)) {
			return {
				agreed: false,
				reason: `caseEvidence.${name} differs: expected=${JSON.stringify(a)} observed=${JSON.stringify(b)}`,
			}
		}
	}
	return { agreed: true }
}

/** The verdict of a whole-roster comparison. */
export interface ComparisonVerdict {
	expectedCount: number
	observedCount: number
	agreedCount: number
	discrepancies: string[]
	unexecuted: string[]
	/** True only when 49/49 exact admissible agreements and zero defects. */
	pass: boolean
}

/**
 * Compare the FULL expected and observed row sets under N1..N5.
 *
 * Refuses on any duplicate, missing, extra or mismatched key, on a stale or
 * foreign provenance digest, and on any unexecuted observation. It never
 * normalizes a failing value and never turns a failure into a success.
 */
export function compareRoster(
	expectedRows: readonly CorrespondenceRow[],
	observedRows: readonly CorrespondenceRow[],
	context: QualificationContext,
): ComparisonVerdict {
	const rosterKeys = context.roster.rows.map((row) => row.caseKey)
	const keySet = new Set(rosterKeys)
	const discrepancies: string[] = []
	const unexecuted: string[] = []

	const index = (rows: readonly CorrespondenceRow[], side: string): Map<string, CorrespondenceRow> => {
		const map = new Map<string, CorrespondenceRow>()
		for (const row of rows) {
			if (row.side !== side) {
				discrepancies.push(`${row.caseKey}: row side is ${JSON.stringify(row.side)}, expected ${side}`)
			}
			if (map.has(row.caseKey)) {
				discrepancies.push(`${row.caseKey}: duplicate ${side} row`)
				continue
			}
			map.set(row.caseKey, row)
		}
		return map
	}

	const expectedByKey = index(expectedRows, "expected")
	const observedByKey = index(observedRows, "observed")

	for (const side of ["expected", "observed"] as const) {
		const map = side === "expected" ? expectedByKey : observedByKey
		for (const caseKey of map.keys()) {
			if (!keySet.has(caseKey)) {
				discrepancies.push(`${caseKey}: extra ${side} key not in the frozen roster`)
			}
		}
		for (const caseKey of rosterKeys) {
			if (!map.has(caseKey)) {
				discrepancies.push(`${caseKey}: missing ${side} row`)
			}
		}
	}

	let agreedCount = 0
	for (const caseKey of rosterKeys) {
		const expected = expectedByKey.get(caseKey)
		const observed = observedByKey.get(caseKey)
		if (expected === undefined || observed === undefined) {
			continue
		}
		try {
			validateRow(expected, context)
			validateRow(observed, context)
		} catch (error) {
			discrepancies.push(
				`${caseKey}: ${error instanceof CorrespondenceRefusal ? error.message : String(error)}`,
			)
			continue
		}
		// W1b.1 — BOTH sides are already bound to the trusted subject by
		// validateRow. These cross-checks catch a subject whose expected and
		// observed identities were collapsed onto one another.
		if (expected.provenance.sourceDigest !== observed.provenance.sourceDigest) {
			discrepancies.push(`${caseKey}: expected/observed sourceDigest disagree`)
			continue
		}
		if (expected.provenance.rosterDigest !== observed.provenance.rosterDigest) {
			discrepancies.push(`${caseKey}: expected/observed rosterDigest disagree`)
			continue
		}
		if (expected.provenance.harnessDigest !== observed.provenance.harnessDigest) {
			discrepancies.push(`${caseKey}: expected/observed harnessDigest disagree`)
			continue
		}
		// The compiled oracle and the production collector are DISTINCT
		// identities; a subject that makes them the same binary is refused.
		if (expected.provenance.collector === observed.provenance.collector) {
			discrepancies.push(
				`${caseKey}: expected and observed collector identities are identical (${expected.provenance.collector}); the compiled oracle and the production collector must be distinguishable`,
			)
			continue
		}
		// N2 — the DECLARED opaque-incarnation identity renaming is applied here,
		// at comparison time only, to BOTH sides in the same field order. The
		// renaming is bijective per row, so an asserted identity equality is
		// still an equality and an asserted difference is still a difference.
		const pair = comparePair(
			canonicalizeOpaqueIncarnations(expected),
			canonicalizeOpaqueIncarnations(observed),
		)
		if (!pair.agreed) {
			discrepancies.push(`${caseKey}: ${pair.reason}`)
			continue
		}
		agreedCount += 1
	}

	const pass =
		discrepancies.length === 0 &&
		unexecuted.length === 0 &&
		agreedCount === rosterKeys.length &&
		expectedRows.length === rosterKeys.length &&
		observedRows.length === rosterKeys.length

	return {
		expectedCount: expectedRows.length,
		observedCount: observedRows.length,
		agreedCount,
		discrepancies,
		unexecuted,
		pass,
	}
}

/**
 * Build the qualification context from the ACTUAL frozen roster document and an
 * admitted subject. Refuses a blank/malformed subject and a roster that is not
 * the hash-anchored frozen document.
 */
export function createQualificationContext(
	rosterAbsolutePath: string,
	subject: RequiredSubject,
): QualificationContext {
	const roster = extractFrozenRoster(rosterAbsolutePath)
	if (roster.sourceSha256 !== FROZEN_CORRESPONDENCE_SHA256) {
		throw new CorrespondenceRefusal(
			`roster sha256 ${roster.sourceSha256} is not the frozen anchor ${FROZEN_CORRESPONDENCE_SHA256}`,
		)
	}
	if (subject.rosterDigest !== FROZEN_CORRESPONDENCE_SHA256) {
		throw new CorrespondenceRefusal(
			`subject rosterDigest ${subject.rosterDigest} is not the frozen anchor ${FROZEN_CORRESPONDENCE_SHA256}`,
		)
	}
	for (const name of [
		"sourceDigest",
		"harnessDigest",
		"oracleArtifactDigest",
		"collectorArtifactDigest",
		"oracleCollector",
		"productionCollector",
	] as const) {
		if (!isNonBlankString(subject[name])) {
			throw new CorrespondenceRefusal(
				`subject.${name} is blank (a required binding may not be omitted)`,
			)
		}
	}
	if (!Array.isArray(subject.oracleInvocation) || subject.oracleInvocation.length === 0) {
		throw new CorrespondenceRefusal("subject.oracleInvocation is missing the actual oracle command")
	}
	if (!Array.isArray(subject.collectorInvocation) || subject.collectorInvocation.length === 0) {
		throw new CorrespondenceRefusal("subject.collectorInvocation is missing the actual collector command")
	}
	if (subject.admittedRuntimeClasses.length === 0) {
		throw new CorrespondenceRefusal("subject.admittedRuntimeClasses is empty")
	}
	assertCaseContractBoundToRoster(roster)
	return { roster, contract: contractIndex(), subject }
}

/**
 * CLI: compare two supplied row documents under an explicitly supplied subject.
 *
 *   bun lri01c2.correspondence-compare.ts --expected <json> --observed <json> \
 *     --subject <json>
 *
 * The subject file carries EVERY required binding (source digest, harness
 * digest, oracle/collector identities and artifacts, invocations, runtime
 * classes and the admission route). There is no optional binding: a missing or
 * blank field refuses. Exits 0 ONLY on a 49/49 exact admissible agreement.
 */
if (import.meta.main) {
	const args = process.argv.slice(2)
	const flag = (name: string): string | undefined => {
		const i = args.indexOf(name)
		return i >= 0 ? args[i + 1] : undefined
	}
	const expectedPath = flag("--expected")
	const observedPath = flag("--observed")
	const subjectPath = flag("--subject")
	if (expectedPath === undefined || observedPath === undefined || subjectPath === undefined) {
		console.error(
			"usage: lri01c2.correspondence-compare.ts --expected <json> --observed <json> --subject <json>",
		)
		process.exit(2)
	}
	const load = (path: string): { rows: CorrespondenceRow[] } => JSON.parse(readFileSync(path, "utf8"))
	const expectedDoc = load(expectedPath)
	const observedDoc = load(observedPath)
	const subjectDoc = JSON.parse(readFileSync(subjectPath, "utf8")) as RequiredSubject & {
		rosterPath?: string
	}
	const rosterPath =
		subjectDoc.rosterPath ?? `${process.cwd()}/${FROZEN_CORRESPONDENCE_PATH}`
	const context = createQualificationContext(rosterPath, subjectDoc)
	const verdict = compareRoster(expectedDoc.rows, observedDoc.rows, context)
	console.log(JSON.stringify(verdict, null, 2))
	if (!verdict.pass) {
		process.exit(1)
	}
}

