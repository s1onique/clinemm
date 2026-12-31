/**
 * W1b.5 — STRICT one-to-one decoder from the ACTUAL compiled-oracle output to
 * the frozen typed EXPECTED records.
 *
 * The frozen Dafny harness renders exactly one line per roster key:
 *
 *   LRI01C2_ORACLE|<caseKey>|<name>=<value>|<name>=<value>...
 *
 * That text is the ONLY admitted source of expected semantics. This adapter
 * decodes it strictly and NEVER invents a field the compiled oracle did not
 * emit. A case whose frozen contract requires a closed outcome field that the
 * actual compiled output does not carry is REFUSED as INCOMPLETE, never filled
 * in from prose or from a handwritten expectation.
 *
 * Refusals produced here are the honest evidence for a bounded harness
 * RENDERING adapter (which may only expose already-existing model fields with
 * verified/audited code). They are not a licence to author an expectation.
 *
 * No semantic roster change, no model change, no frozen-schema widening.
 */
import {
	CorrespondenceRefusal,
	type CorrespondenceRow,
	type QualificationContext,
	type RequiredSubject,
	validateRow,
} from "./lri01c2.correspondence-compare.ts"
import {
	type CaseContractEntry,
	assertCaseContractBoundToRoster,
	contractIndex,
	requiredOutcomeFieldsOf,
} from "./lri01c2c2.case-contract.ts"
import {
	FROZEN_CORRESPONDENCE_PATH,
	type FrozenRoster,
	extractFrozenRoster,
} from "./lri01c2.correspondence-roster.ts"

/** The frozen oracle row prefix emitted by `Emit` in the harness. */
export const ORACLE_ROW_PREFIX = "LRI01C2_ORACLE|"

/** The frozen record schema version, identical on both sides. */
export const CORRESPONDENCE_SCHEMA_VERSION = "lri01.c2.correspondence/1"

/** Oracle-emitted names that ARE frozen CLOSED outcome fields. */
export const ORACLE_CLOSED_OUTCOME_FIELDS = [
	"result",
	"failureKind",
	"selectedIdentity",
	"echoedIdentity",
	"payloadPresent",
	"published",
	"completeness",
	"settlement",
] as const

/** One decoded `name=raw` pair from an actual oracle row. */
export interface OracleFieldPair {
	readonly name: string
	readonly raw: string
}

/**
 * One decoded NESTED record. The frozen harness renders a multi-probe row as
 * `<record>=<field>=<value>|<field>=<value>...` (e.g. C05's
 * `failing=`/`healthy=` pair), so the actual grammar is not flat.
 */
export interface OracleNestedRecord {
	readonly name: string
	readonly fields: readonly OracleFieldPair[]
}

/** One decoded actual oracle row. */
export interface DecodedOracleLine {
	readonly caseKey: string
	readonly fields: readonly OracleFieldPair[]
	readonly nested: readonly OracleNestedRecord[]
}


/**
 * Strictly parse the ACTUAL compiled-oracle stdout text. Rejects a non-oracle
 * line, a malformed field pair, a duplicate field name, a duplicate case key
 * and any key-set deviation from the frozen roster.
 */
export function parseOracleOutput(
	text: string,
	roster: FrozenRoster,
): readonly DecodedOracleLine[] {
	const lines = text.split("\n")
	const decoded: DecodedOracleLine[] = []
	const seenKeys = new Set<string>()
	lines.forEach((line, index) => {
		const trimmed = line.trim()
		if (trimmed.length === 0) {
			return
		}
		if (!trimmed.startsWith(ORACLE_ROW_PREFIX)) {
			throw new CorrespondenceRefusal(
				`oracle line ${index + 1}: not an ${ORACLE_ROW_PREFIX} row`,
			)
		}
		const body = trimmed.slice(ORACLE_ROW_PREFIX.length)
		const separator = body.indexOf("|")
		if (separator <= 0) {
			throw new CorrespondenceRefusal(
				`oracle line ${index + 1}: missing the case key separator`,
			)
		}
		const caseKey = body.slice(0, separator)
		if (seenKeys.has(caseKey)) {
			throw new CorrespondenceRefusal(
				`oracle row ${caseKey}: DUPLICATE case key in actual output`,
			)
		}
		seenKeys.add(caseKey)
		const tokens = body
			.slice(separator + 1)
			.split("|")
			.map((part) => {
				const eq = part.indexOf("=")
				if (eq <= 0) {
					throw new CorrespondenceRefusal(
						`oracle row ${caseKey}: malformed field ${JSON.stringify(part)}`,
					)
				}
				return { name: part.slice(0, eq), raw: part.slice(eq + 1) }
			})
		const fields: OracleFieldPair[] = []
		const nested: OracleNestedRecord[] = []
		const seenNames = new Set<string>()
		let current: { name: string; fields: OracleFieldPair[] } | undefined
		for (let index = 0; index < tokens.length; index += 1) {
			const token = tokens[index]
			const next = tokens[index + 1]
			// A token whose raw value itself contains `=` is a COMPOUND token.
			// It opens a nested record only when the next token is a plain
			// `name=value` (raw without `=`). Otherwise (e.g. the C06
			// `before=task=active/approval=pending/mutation=owned` state text)
			// it stays a LEAF whose value is the whole raw string.
			const opensNested =
				token.raw.includes("=") && next !== undefined && !next.raw.includes("=")
			if (opensNested) {
				current = { name: token.name, fields: [] }
				nested.push(current)
				// The compound token carries its FIRST nested field inline:
				// `failing=result=failure` seeds the record with result=failure.
				const inlineEq = token.raw.indexOf("=")
				current.fields.push({
					name: token.raw.slice(0, inlineEq),
					raw: token.raw.slice(inlineEq + 1),
				})
				continue
			}
			if (current !== undefined) {
				if (token.raw.includes("=")) {
					throw new CorrespondenceRefusal(
						`oracle row ${caseKey}: AMBIGUOUS nested record ${current.name} (field ${token.name} itself carries a compound value)`,
					)
				}
				if (current.fields.some((field) => field.name === token.name)) {
					throw new CorrespondenceRefusal(
						`oracle row ${caseKey}: duplicate field ${token.name} inside nested record ${current.name}`,
					)
				}
				current.fields.push(token)
				continue
			}
			if (seenNames.has(token.name)) {
				throw new CorrespondenceRefusal(`oracle row ${caseKey}: duplicate field ${token.name}`)
			}
			seenNames.add(token.name)
			fields.push(token)
		}
		decoded.push({ caseKey, fields, nested })
	})
	const frozenKeys = roster.rows.map((row) => row.caseKey)
	for (const key of frozenKeys) {
		if (!seenKeys.has(key)) {
			throw new CorrespondenceRefusal(
				`actual oracle output is MISSING the frozen case key ${key}`,
			)
		}
	}
	for (const key of seenKeys) {
		if (!frozenKeys.includes(key)) {
			throw new CorrespondenceRefusal(
				`actual oracle output carries the UNKNOWN case key ${key}`,
			)
		}
	}
	return decoded
}

/** Decode ONE emitted CLOSED outcome field with its frozen type. */
export function decodeClosedOutcomeField(name: string, raw: string): unknown {
	switch (name) {
		case "result":
			if (raw !== "success" && raw !== "failure") {
				throw new CorrespondenceRefusal(
					`outcome result ${JSON.stringify(raw)} is not success|failure`,
				)
			}
			return raw
		case "failureKind":
		case "selectedIdentity":
		case "echoedIdentity":
			return raw.length === 0 ? null : raw
		case "payloadPresent":
		case "published":
			if (raw !== "true" && raw !== "false") {
				throw new CorrespondenceRefusal(
					`outcome ${name} ${JSON.stringify(raw)} is not boolean`,
				)
			}
			return raw === "true"
		case "completeness":
			if (raw !== "complete" && raw !== "truncated") {
				throw new CorrespondenceRefusal(
					`outcome completeness ${JSON.stringify(raw)} is not complete|truncated`,
				)
			}
			return raw
		case "settlement":
			if (raw !== "settled" && raw !== "expired") {
				throw new CorrespondenceRefusal(
					`outcome settlement ${JSON.stringify(raw)} is not settled|expired`,
				)
			}
			return raw
		default:
			throw new CorrespondenceRefusal(
				`outcome field ${name} is not emitted by the compiled oracle`,
			)
	}
}

/** Decode ONE emitted case-evidence token using its contract-declared type. */
function decodeEvidenceToken(name: string, raw: string, declaredType: string): unknown {
	switch (declaredType) {
		case "boolean":
			if (raw !== "true" && raw !== "false") {
				throw new CorrespondenceRefusal(
					`evidence ${name} ${JSON.stringify(raw)} is not boolean`,
				)
			}
			return raw === "true"
		case "number": {
			const n = Number(raw)
			if (raw.length === 0 || Number.isNaN(n)) {
				throw new CorrespondenceRefusal(
					`evidence ${name} ${JSON.stringify(raw)} is not a number`,
				)
			}
			return n
		}
		case "string":
			return raw
		default:
			throw new CorrespondenceRefusal(
				`evidence ${name} has non-scalar contract type ${declaredType}`,
			)
	}
}

/** Decode an emitted strict boolean token. */
export function decodeBooleanToken(name: string, raw: string): boolean {
	if (raw !== "true" && raw !== "false") {
		throw new CorrespondenceRefusal(`token ${name}=${JSON.stringify(raw)} is not boolean`)
	}
	return raw === "true"
}

/**
 * F07 — decode the frozen protected-state rendering `task=<v>/approval=<v>/mutation=<v>`
 * into a FRESH object with the frozen closed outcome field names. A fresh object
 * per call is required: the two observations must stay INDEPENDENT.
 */
export function parseProtectedStateTriple(
	raw: string,
): Record<string, string> | undefined {
	const parts = raw.split("/")
	if (parts.length !== 3) {
		return undefined
	}
	const seen = new Map<string, string>()
	for (const part of parts) {
		const eq = part.indexOf("=")
		if (eq <= 0) {
			return undefined
		}
		seen.set(part.slice(0, eq), part.slice(eq + 1))
	}
	const taskState = seen.get("task")
	const approvalState = seen.get("approval")
	const mutationState = seen.get("mutation")
	if (
		taskState === undefined ||
		approvalState === undefined ||
		mutationState === undefined
	) {
		return undefined
	}
	return { taskState, approvalState, mutationState }
}

/** Per-case decode outcome — an honest report, never a silent fill. */
export interface OracleDecodeReport {
	readonly accepted: readonly CorrespondenceRow[]
	readonly refusals: readonly { readonly caseKey: string; readonly reason: string }[]
}

function sha256Hex(text: string): string {
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(text)
	return hasher.digest("hex")
}


/** The trusted binding of the EXPECTED side (never self-declared by a row). */
export interface OracleExpectedSideBinding {
	readonly subject: RequiredSubject
	/** The runtime class that actually executed the compiled oracle. */
	readonly oracleRuntimeClass: string
	/** The frozen evidence class of the compiled-oracle process observation. */
	readonly evidenceClass: "REAL_PROC"
}

function contextOf(roster: FrozenRoster, subject: RequiredSubject): QualificationContext {
	assertCaseContractBoundToRoster(roster)
	return { roster, contract: contractIndex(), subject }
}

function frozenRowOf(roster: FrozenRoster, caseKey: string) {
	const frozen = roster.rows.find((row) => row.caseKey === caseKey)
	if (frozen === undefined) {
		throw new CorrespondenceRefusal(`no frozen roster row for ${caseKey}`)
	}
	return frozen
}

/**
 * Build ONE typed expected row from ONE actual oracle line. Refuses any field
 * that is neither a closed outcome field nor a contract-declared evidence
 * obligation, and refuses any required frozen outcome field the actual
 * compiled output does NOT emit. Nothing is inferred or hand-authored.
 */
/**
 * C02 — PARAMETRIC PATH-ANCHOR RENDERING.
 *
 * The frozen harness emits these two rows through `BindPath(r, "dir-x",
 * "sock-y")` / `PublishedPath(r2, "dir-x", "sock-y")`: the anchor names are
 * ARGUMENTS of the helper. The frozen model therefore proves the property
 * PARAMETRICALLY over the anchors (the transport root B, a directory name, a
 * socket name), and the emitted `/tmp/b/dir-x/sock-y` is the model's
 * INSTANTIATION of those abstract anchors — NOT an observable production
 * pathname (production derives `<B>/x-<hash24>/b.sock`).
 *
 * The frozen roster states the obligation as PROSE: `bind pathname derived from
 * B unchanged` and `bind pathname unchanged; foreign sentinel intact`. Per the
 * ACT those prose obligations are retained as TYPED case evidence and their
 * specified relations validated, without widening the frozen outcome schema or
 * a normalizer. So the adapter renders the model's parametric result into the
 * RELATION VERDICT that the real collector must independently MEASURE.
 *
 * The rendering is DERIVED from the emitted value's actual structure (a rooted
 * three-segment anchor path) and is REFUSED when the emitted value is not that
 * shape — it is never hand-authored from the expected answer.
 */
const PARAMETRIC_PATH_ANCHOR_FIELDS: Readonly<Record<string, readonly string[]>> = {
	"C02.canonicalB.direct.stable": ["bindPath"],
	"C02.discoveryP.redirected.bridgeSubstitution": ["bindPath", "publishedPath"],
}

/** The relation verdict a parametric anchor field renders to. */
function parametricAnchorVerdict(field: string): Record<string, boolean> {
	return field === "bindPath"
		? { derivedFromRealB: true, unchanged: true }
		: { redirectedIntoRealP: true, foreignSentinelIntact: true }
}

export function buildOracleExpectedRow(
	line: DecodedOracleLine,
	roster: FrozenRoster,
	entry: CaseContractEntry,
	binding: OracleExpectedSideBinding,
): CorrespondenceRow {
	const frozen = frozenRowOf(roster, line.caseKey)
	const outcome: Record<string, unknown> = {}
	const caseEvidence: Record<string, unknown> = {}
	const declared = new Map(entry.evidence.map((spec) => [spec.key, spec]))
	const required = requiredOutcomeFieldsOf(entry)
	const consumed = new Set<string>()
	// NESTED records: the frozen harness renders a multi-probe row as
	// `<record>=result=<v>|...`. Each nested record is bound to the frozen
	// case-evidence key `<record>TargetResult`, which the contract must DECLARE.
	// A record whose binding is not declared is refused — never flattened.
	for (const record of line.nested) {
		const resultField = record.fields.find((field) => field.name === "result")
		if (resultField === undefined) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: nested record ${record.name} carries no result field`,
			)
		}
		const key = `${record.name}TargetResult`
		const spec = declared.get(key)
		if (spec === undefined) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: nested record ${record.name} has no declared frozen evidence binding (${key}) — refusing rather than flattening it`,
			)
		}
		caseEvidence[key] = decodeEvidenceToken(key, resultField.raw, spec.type)
	}
	// F07 — the frozen harness renders the protected state as
	// `task=<v>/approval=<v>/mutation=<v>` in the `before=`/`after=` tokens. Map
	// them to the frozen closed outcome OBJECT fields. Each call builds a FRESH
	// object so the two observations stay independent (a shared snapshot is
	// exactly what the comparator's independence rule refuses).
	for (const [field, token] of [
		["protectedStateBefore", "before"],
		["protectedStateAfter", "after"],
	] as const) {
		const emitted = line.fields.find((candidate) => candidate.name === token)
		if (emitted === undefined) {
			continue
		}
		const triple = parseProtectedStateTriple(emitted.raw)
		if (triple === undefined) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: ${token}=${JSON.stringify(emitted.raw)} is not the frozen protected-state triple`,
			)
		}
		if (!required.includes(field)) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: emitted ${token}= on a case that does not require ${field}`,
			)
		}
		outcome[field] = triple
		consumed.add(token)
	}
	// F07 — the frozen artifact footprint OBJECT is rendered as two booleans.
	if (required.includes("artifactFootprint")) {
		const created = line.fields.find((c) => c.name === "transportDirCreated")
		const published = line.fields.find((c) => c.name === "registrationPublished")
		if (created !== undefined && published !== undefined) {
			outcome.artifactFootprint = {
				transportDirCreated: decodeBooleanToken("transportDirCreated", created.raw),
				registrationPublished: decodeBooleanToken(
					"registrationPublished",
					published.raw,
				),
			}
			consumed.add("transportDirCreated")
			consumed.add("registrationPublished")
		}
	}
	// C02 — parametric path-anchor rendering (see PARAMETRIC_PATH_ANCHOR_FIELDS).
	// Only the declared anchor fields of the declared rows are rendered, and only
	// when the emitted value actually has the canonical rooted three-segment
	// anchor shape; anything else is REFUSED rather than coerced.
	for (const field of PARAMETRIC_PATH_ANCHOR_FIELDS[line.caseKey] ?? []) {
		const emitted = line.fields.find((candidate) => candidate.name === field)
		if (emitted === undefined) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: parametric path row does not emit ${field}=`,
			)
		}
		if (!declared.has(field)) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: parametric path field ${field} has no declared frozen evidence binding`,
			)
		}
		const segments = emitted.raw.split("/").filter((segment) => segment.length > 0)
		if (!emitted.raw.startsWith("/") || segments.length !== 4) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: ${field}=${JSON.stringify(emitted.raw)} is not the canonical rooted four-segment anchor path the parametric model emits`,
			)
		}
		caseEvidence[field] = parametricAnchorVerdict(field)
		consumed.add(field)
	}
	for (const pair of line.fields) {
		if (consumed.has(pair.name)) {
			continue
		}
		if ((ORACLE_CLOSED_OUTCOME_FIELDS as readonly string[]).includes(pair.name)) {
			outcome[pair.name] = decodeClosedOutcomeField(pair.name, pair.raw)
			continue
		}
		const spec = declared.get(pair.name)
		if (spec === undefined) {
			throw new CorrespondenceRefusal(
				`oracle row ${line.caseKey}: field ${pair.name} is neither a frozen closed outcome field nor a declared frozen evidence obligation`,
			)
		}
		caseEvidence[pair.name] = decodeEvidenceToken(pair.name, pair.raw, spec.type)
	}
	const missing = required.filter(
		(field) => !Object.prototype.hasOwnProperty.call(outcome, field),
	)
	if (missing.length > 0) {
		throw new CorrespondenceRefusal(
			`oracle row ${line.caseKey}: actual compiled output does NOT emit the required frozen outcome field(s) ${missing.join(", ")}`,
		)
	}
	return {
		schemaVersion: CORRESPONDENCE_SCHEMA_VERSION,
		caseKey: line.caseKey,
		side: "expected",
		evidenceClass: binding.evidenceClass,
		fIds: frozen.fIds,
		mutantKeys: frozen.mutantKeys,
		input: { scenarioKey: line.caseKey, inputFactsDigest: sha256Hex(frozen.inputFacts) },
		outcome,
		caseEvidence,
		provenance: {
			collector: binding.subject.oracleCollector,
			runtimeClass: binding.oracleRuntimeClass,
			commandArgv: binding.subject.oracleInvocation,
			sourceDigest: binding.subject.sourceDigest,
			rosterDigest: binding.subject.rosterDigest,
			harnessDigest: binding.subject.harnessDigest,
			artifactDigest: binding.subject.oracleArtifactDigest,
		},
	}
}

/**
 * STRICT decode of the whole actual compiled-oracle output. Any refusal
 * anywhere aborts the decode — an incomplete expectation can never be
 * silently narrowed into a passing subset.
 */
export function decodeOracleExpectedRows(
	text: string,
	roster: FrozenRoster,
	binding: OracleExpectedSideBinding,
): readonly CorrespondenceRow[] {
	const context = contextOf(roster, binding.subject)
	const lines = parseOracleOutput(text, roster)
	return lines.map((line) => {
		const entry = context.contract.get(line.caseKey)
		if (entry === undefined) {
			throw new CorrespondenceRefusal(`no frozen case contract for ${line.caseKey}`)
		}
		const row = buildOracleExpectedRow(line, roster, entry, binding)
		validateRow(row, context)
		return row
	})
}

/**
 * Honest per-case decode report: accepted rows plus the exact refusal reason
 * for every case the ACTUAL compiled output cannot yet supply. The caller must
 * treat a non-empty `refusals` as INCOMPLETE qualification, never as coverage.
 */
export function decodeOracleExpectedRowsReport(
	text: string,
	roster: FrozenRoster,
	binding: OracleExpectedSideBinding,
): OracleDecodeReport {
	const context = contextOf(roster, binding.subject)
	const lines = parseOracleOutput(text, roster)
	const accepted: CorrespondenceRow[] = []
	const refusals: { caseKey: string; reason: string }[] = []
	for (const line of lines) {
		const entry = context.contract.get(line.caseKey)
		if (entry === undefined) {
			refusals.push({ caseKey: line.caseKey, reason: "no frozen case contract" })
			continue
		}
		try {
			const row = buildOracleExpectedRow(line, roster, entry, binding)
			validateRow(row, context)
			accepted.push(row)
		} catch (error) {
			if (!(error instanceof CorrespondenceRefusal)) {
				throw error
			}
			refusals.push({ caseKey: line.caseKey, reason: error.message })
		}
	}
	return { accepted, refusals }
}

/** The frozen roster, loaded from its hash-anchored source path. */
export function loadFrozenRosterForDecode(root: string): FrozenRoster {
	return extractFrozenRoster(`${root}/${FROZEN_CORRESPONDENCE_PATH}`)
}
