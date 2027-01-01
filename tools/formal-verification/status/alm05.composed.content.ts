/**
 * ALM-05 typed policy refusal — CONTENT-DERIVED RECEIPT VALIDATION (C9/R4b).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * A receipt's artifact digest equality proves BYTE INTEGRITY, not meaning. This
 * validator independently derives the required outcome by PARSING the actual
 * bound evidence artifact CONTENTS and comparing that with what the receipt
 * claims. Receipt-supplied phase PASS / exit / mutation / emitted / refused
 * fields are never trusted: a correctly hashed but failing, empty, malformed or
 * forged artifact is refused for its own cause.
 *
 * The canonical native gate/index remains the sole acceptance authority; this is
 * correspondence/qualification evidence, not acceptance.
 */
import {
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	type Alm05ComposedPhaseId,
} from "../verification/alm05.composed.campaign.ts"
import {
	ALM05_CELL_RELATIONS,
	ALM05_D_COLUMNS,
	ALM05_D_EXPECTED_FIELDS,
} from "../verification/alm05.correspondence.manifest.ts"
import {
	buildAlm05ExpectedIndex,
	buildAlm05RelationCoverage,
} from "./alm05.correspondence.validator.ts"

export interface Alm05ContentReason {
	readonly code: string
	readonly detail?: string
}

export interface Alm05ContentValidationInput {
	/** The receipt object under validation (already structurally parsed). */
	readonly receipt: Readonly<Record<string, unknown>>
	/** Reads the ACTUAL artifact bytes by repository-relative path. */
	readonly readArtifact: (absoluteArtifactName: string) => string | null
	/**
	 * Reads the ACTUAL frozen model source. Required: the intended postcondition
	 * of every mutant is INDEPENDENTLY mapped to the lemma its obligation names
	 * from this source — a diagnostic group alone is never trusted, and the
	 * mapping is never inferred from the expected roster.
	 */
	readonly readModelSource?: () => string | null
}

export interface Alm05ContentValidationResult {
	readonly accepted: boolean
	readonly reasons: readonly Alm05ContentReason[]
	/** Facts DERIVED from artifact content (never copied from the receipt). */
	readonly derived: {
		readonly verifyErrors: Readonly<Record<string, number>>
		readonly auditFindings: Readonly<Record<string, number>>
		readonly oracleEmitted: readonly string[]
		readonly mutantKills: readonly string[]
		readonly adverseRefusals: readonly string[]
	}
}

const SUMMARY_RE = /(\d+)\s+verified,\s+(\d+)\s+errors?/i
const FINDINGS_RE = /(\d+)\s+findings?/i
const SYNTAX_LIKE_RE = /syntax error|type error|cannot resolve|unresolved import|unresolved identifier/i

function phaseOf(receipt: Readonly<Record<string, unknown>>, phaseId: Alm05ComposedPhaseId) {
	const phases = Array.isArray(receipt.phases) ? (receipt.phases as unknown[]) : []
	for (const raw of phases) {
		if (raw === null || typeof raw !== "object") continue
		const phase = raw as Record<string, unknown>
		if (phase.phaseId === phaseId) return phase
	}
	return null
}

function artifactNamesOf(receipt: Readonly<Record<string, unknown>>, phaseId: Alm05ComposedPhaseId): string[] {
	const phase = phaseOf(receipt, phaseId)
	const artifacts = phase !== null && Array.isArray(phase.artifacts) ? (phase.artifacts as unknown[]) : []
	const names: string[] = []
	for (const raw of artifacts) {
		if (raw === null || typeof raw !== "object") continue
		const path = (raw as Record<string, unknown>).path
		if (typeof path === "string" && path.length > 0) names.push(path)
	}
	return names
}

/** Derive the Dafny verify/audit outcome from ACTUAL log content. */
function deriveVerifyAudit(
	read: (name: string) => string | null,
	names: readonly string[],
	reasons: Alm05ContentReason[],
	verifyErrors: Record<string, number>,
	auditFindings: Record<string, number>,
): void {
	for (const name of names) {
		const text = read(name)
		if (text === null) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_UNREADABLE", detail: name })
			continue
		}
		if (text.trim().length === 0) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_EMPTY", detail: name })
			continue
		}
		if (name.endsWith(".verify.log")) {
			const match = SUMMARY_RE.exec(text)
			if (match === null) {
				reasons.push({ code: "ALM05_CONTENT_VERIFY_SUMMARY_ABSENT", detail: name })
				continue
			}
			const verified = Number.parseInt(match[1]!, 10)
			const errors = Number.parseInt(match[2]!, 10)
			verifyErrors[name] = errors
			if (verified <= 0) {
				reasons.push({ code: "ALM05_CONTENT_VERIFY_NO_DECLARATIONS", detail: `${name}:${verified}` })
			}
			if (errors !== 0) {
				reasons.push({ code: "ALM05_CONTENT_VERIFY_ERRORS", detail: `${name}:${errors}` })
			}
		} else if (name.endsWith(".audit.log")) {
			const match = FINDINGS_RE.exec(text)
			if (match === null) {
				reasons.push({ code: "ALM05_CONTENT_AUDIT_SUMMARY_ABSENT", detail: name })
				continue
			}
			const findings = Number.parseInt(match[1]!, 10)
			auditFindings[name] = findings
			if (findings !== 0) {
				reasons.push({ code: "ALM05_CONTENT_AUDIT_FINDINGS", detail: `${name}:${findings}` })
			}
		}
	}
}

/** Derive the emitted oracle subkey set from the ACTUAL oracle stdout artifact. */
function deriveOracle(
	read: (name: string) => string | null,
	reasons: Alm05ContentReason[],
): readonly string[] {
	const text = read("oracle.stdout.log")
	if (text === null) {
		reasons.push({ code: "ALM05_CONTENT_ARTIFACT_UNREADABLE", detail: "oracle.stdout.log" })
		return []
	}
	if (text.trim().length === 0) {
		reasons.push({ code: "ALM05_CONTENT_ARTIFACT_EMPTY", detail: "oracle.stdout.log" })
		return []
	}
	const rows = new Map<string, string[][]>()
	for (const line of text.split(/\r?\n/)) {
		if (line.trim().length === 0) continue
		const cells = line.split("\t")
		if (cells.length < 2) continue
		const name = cells[0]!
		const list = rows.get(name) ?? []
		list.push(cells.slice(1))
		rows.set(name, list)
	}
	const emitted: string[] = []
	for (const required of ALM05_ORACLE_SUBKEYS) {
		const list = rows.get(required) ?? []
		if (list.length === 0) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_SUBKEY_ABSENT", detail: required })
			continue
		}
		if (list.length > 1) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_SUBKEY_DUPLICATE", detail: required })
			continue
		}
		const fields = list[0]!
		// exact row schema + exact canonical column values from the frozen manifest
		if (fields.length !== ALM05_D_COLUMNS.length) {
			reasons.push({
				code: "ALM05_CONTENT_ORACLE_ROW_SCHEMA_INVALID",
				detail: `${required}:${fields.length}`,
			})
			continue
		}
		const expected = ALM05_D_EXPECTED_FIELDS[required as keyof typeof ALM05_D_EXPECTED_FIELDS]
		if (expected === undefined) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_EXPECTATION_ABSENT", detail: required })
			continue
		}
		let mismatch: string | null = null
		for (let i = 0; i < ALM05_D_COLUMNS.length; i += 1) {
			if (fields[i] !== expected[i]) {
				mismatch = `${ALM05_D_COLUMNS[i]}:${String(fields[i])}!=${String(expected[i])}`
				break
			}
		}
		if (mismatch !== null) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_ROW_FIELD_MISMATCH", detail: `${required}:${mismatch}` })
			continue
		}
		emitted.push(required)
	}
	for (const name of rows.keys()) {
		if (!(ALM05_ORACLE_SUBKEYS as readonly string[]).includes(name)) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_FOREIGN_ROW", detail: name })
		}
	}
	return emitted
}

/**
 * Extract the `ensures` clauses of the lemma named by an obligation from the
 * ACTUAL model source. This is the independent line→declaration mapping: the
 * declaration identity comes from the frozen model, never from the log's claim
 * and never from the expected roster.
 */
function lemmaEnsuresClauses(modelSource: string, lemmaName: string): readonly string[] {
	const lines = modelSource.split(/\r?\n/)
	const start = lines.findIndex((line) => new RegExp(`^lemma\\s+${lemmaName}\\b`).test(line))
	if (start < 0) return []
	const clauses: string[] = []
	for (let i = start + 1; i < lines.length; i += 1) {
		const line = lines[i]!
		if (/^(lemma|function|predicate|datatype|class|method)\s+/.test(line)) break
		const match = /^\s*(ensures\b.*)$/.exec(line)
		if (match !== null) clauses.push(match[1]!.trim().replace(/\s+/g, " "))
	}
	return clauses
}

/** The `ensures` source lines the diagnostic group reports as failed postconditions. */
function failedPostconditionEnsures(logText: string): readonly string[] {
	const lines = logText.split(/\r?\n/)
	const found: string[] = []
	for (let i = 0; i < lines.length; i += 1) {
		if (!/Related location:\s*this is the postcondition that could not be proved/.test(lines[i]!)) {
			continue
		}
		for (let j = i + 1; j < Math.min(i + 5, lines.length); j += 1) {
			const match = /^\s*\d+\s*\|\s?(.*)$/.exec(lines[j]!)
			if (match === null) continue
			const text = match[1]!.trim().replace(/\s+/g, " ")
			if (text.startsWith("ensures")) found.push(text)
			break
		}
	}
	return found
}

/** Derive the intended-postcondition kill set from the ACTUAL mutant logs. */
function deriveMutants(
	read: (name: string) => string | null,
	readModelSource: () => string | null,
	reasons: Alm05ContentReason[],
): readonly string[] {
	const modelSource = readModelSource()
	if (modelSource === null || modelSource.trim().length === 0) {
		reasons.push({ code: "ALM05_CONTENT_MODEL_SOURCE_ABSENT" })
		return []
	}
	const kills: string[] = []
	for (const id of ALM05_MUTATION_IDS) {
		const obligation = ALM05_MUTATION_OBLIGATIONS[id]
		const name = `mutant.${id}.log`
		const text = read(name)
		if (text === null) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_UNREADABLE", detail: name })
			continue
		}
		if (text.trim().length === 0) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_EMPTY", detail: name })
			continue
		}
		// 1. the log must be BOUND to this mutant and to its intended obligation
		const header = /^#\s*ALM-05\s+\S+\s+original mutant\s+(M\d+)\s+\(([A-Za-z]+)\)\s*$/m.exec(text)
		if (header === null) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_IDENTITY_UNBOUND", detail: id })
			continue
		}
		if (header[1] !== id || header[2] !== obligation) {
			reasons.push({
				code: "ALM05_CONTENT_MUTANT_WRONG_MUTANT",
				detail: `${id}:${header[1]}:${header[2]}`,
			})
			continue
		}
		// 2. an ACTUAL nonzero exit of the executed verifier
		const exitMatch = /^#\s*exit=(-?\d+)\s*$/m.exec(text)
		if (exitMatch === null || Number.parseInt(exitMatch[1]!, 10) === 0) {
			reasons.push({
				code: "ALM05_CONTENT_MUTANT_NO_NONZERO_EXIT",
				detail: `${id}:${exitMatch === null ? "absent" : exitMatch[1]}`,
			})
			continue
		}
		// 3. the verifier summary must show the mutant is NOT verified clean
		const summary = SUMMARY_RE.exec(text)
		if (summary === null) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_SUMMARY_ABSENT", detail: id })
			continue
		}
		if (Number.parseInt(summary[2]!, 10) === 0) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_SURVIVED", detail: id })
			continue
		}
		const errorLines = text
			.split(/\r?\n/)
			.filter((line) => /\berror\b/i.test(line) && !SUMMARY_RE.test(line))
		if (errorLines.length === 0) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_SURVIVED", detail: id })
			continue
		}
		if (SYNTAX_LIKE_RE.test(errorLines.join("\n"))) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_NOT_SEMANTIC", detail: id })
			continue
		}
		// 4. an ACTUAL postcondition diagnostic in the full diagnostic group
		if (!errorLines.some((line) => /Error:.*postcondition.*could not be proved/i.test(line))) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_WRONG_CAUSE", detail: id })
			continue
		}
		// 5. INDEPENDENT line→declaration mapping: the failed postcondition must be
		//    one of the `ensures` clauses of the lemma the obligation names.
		const clauses = lemmaEnsuresClauses(modelSource, obligation)
		if (clauses.length === 0) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_OBLIGATION_UNDECLARED", detail: `${id}:${obligation}` })
			continue
		}
		const failed = failedPostconditionEnsures(text)
		if (failed.length === 0) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_POSTCONDITION_UNMAPPED", detail: `${id}:${obligation}` })
			continue
		}
		if (!failed.some((clause) => clauses.includes(clause))) {
			reasons.push({
				code: "ALM05_CONTENT_MUTANT_WRONG_DECLARATION",
				detail: `${id}:${obligation}`,
			})
			continue
		}
		kills.push(id)
	}
	return kills
}

/** Derive the adverse-control refusal set from the ACTUAL control logs. */
function deriveAdverse(
	read: (name: string) => string | null,
	reasons: Alm05ContentReason[],
): readonly string[] {
	const refusals: string[] = []
	for (const id of ALM05_ADVERSE_CONTROL_IDS) {
		const name = `adverse.${id}.log`
		const text = read(name)
		if (text === null) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_UNREADABLE", detail: name })
			continue
		}
		if (text.trim().length === 0) {
			reasons.push({ code: "ALM05_CONTENT_ARTIFACT_EMPTY", detail: name })
			continue
		}
		if (!/\bREFUSED\b/.test(text)) {
			reasons.push({ code: "ALM05_CONTENT_ADVERSE_NOT_REFUSED", detail: id })
			continue
		}
		if (!/cause\s*=\s*intended/.test(text)) {
			reasons.push({ code: "ALM05_CONTENT_ADVERSE_WRONG_CAUSE", detail: id })
			continue
		}
		// the control identity must be BOUND in the artifact, not inferred from
		// the file name: a swapped/renamed log is refused.
		if (!new RegExp(`\\(\\s*${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) {
			reasons.push({ code: "ALM05_CONTENT_ADVERSE_IDENTITY_UNBOUND", detail: id })
			continue
		}
		refusals.push(id)
	}
	return refusals
}

/** Derive the correspondence verdict from the ACTUAL comparator artifact. */
function deriveCorrespondence(
	read: (name: string) => string | null,
	reasons: Alm05ContentReason[],
): void {
	const text = read("correspondence-comparator.json")
	if (text === null) {
		reasons.push({ code: "ALM05_CONTENT_ARTIFACT_UNREADABLE", detail: "correspondence-comparator.json" })
		return
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_MALFORMED" })
		return
	}
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_MALFORMED" })
		return
	}
	const record = parsed as Record<string, unknown>
	if (record.accepted !== true) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_NOT_ACCEPTED" })
	}
	// no unexplained or contradictory comparator reasons
	if (!Array.isArray(record.reasons)) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_REASONS_ABSENT" })
	} else if ((record.reasons as unknown[]).length > 0) {
		reasons.push({
			code: "ALM05_CONTENT_CORRESPONDENCE_UNEXPLAINED_REASON",
			detail: String((record.reasons as unknown[]).length),
		})
	}
	// run/source binding of the comparator artifact itself
	if (typeof record.sourceDigest !== "string" || !/^[0-9a-f]{64}$/.test(record.sourceDigest)) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_SOURCE_DIGEST_INVALID" })
	}
	const comparisons = Array.isArray(record.comparisons) ? (record.comparisons as unknown[]) : []
	if (comparisons.length === 0) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_COMPARISON_LIST_ABSENT" })
	}
	// EXACT membership + population from the frozen manifest (22 keys / 36 cells)
	const coverage = buildAlm05RelationCoverage()
	const expectedCells = buildAlm05ExpectedIndex().map((cell) => `${cell.arm}:${cell.key}`)
	const expectedSet = new Set(expectedCells)
	const seen = new Map<string, number>()
	for (const raw of comparisons) {
		if (raw === null || typeof raw !== "object") {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_MALFORMED" })
			continue
		}
		const entry = raw as Record<string, unknown>
		const cell = `${String(entry.arm)}:${String(entry.key)}`
		seen.set(cell, (seen.get(cell) ?? 0) + 1)
		if (!expectedSet.has(cell)) {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_FOREIGN_CELL", detail: cell })
			continue
		}
		const kind = ALM05_CELL_RELATIONS[cell]
		if (kind === undefined) {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_RELATION_UNDECLARED", detail: cell })
			continue
		}
		if (kind === "capture_insufficient") {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT", detail: cell })
			continue
		}
		// the asserted relation kind must be the manifest's kind for this cell
		if (entry.relation !== kind) {
			reasons.push({
				code: "ALM05_CONTENT_CORRESPONDENCE_RELATION_UNBOUND",
				detail: `${cell}:${String(entry.relation)}`,
			})
			continue
		}
		if (entry.equal !== true) {
			reasons.push({
				code: "ALM05_CONTENT_CORRESPONDENCE_MISMATCH",
				detail: `${String(entry.arm)}:${String(entry.key)}`,
			})
		}
	}
	for (const [cell, count] of seen) {
		if (count > 1) {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_DUPLICATE_CELL", detail: cell })
		}
	}
	for (const cell of expectedCells) {
		if ((seen.get(cell) ?? 0) === 0) {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_CELL_ABSENT", detail: cell })
		}
	}
	// the global verdict counts must agree with the frozen denominator
	if (record.cellCount !== expectedCells.length) {
		reasons.push({
			code: "ALM05_CONTENT_CORRESPONDENCE_CELL_COUNT_INCONSISTENT",
			detail: String(record.cellCount),
		})
	}
	if (record.comparableCount !== coverage.comparableRelations) {
		reasons.push({
			code: "ALM05_CONTENT_CORRESPONDENCE_COMPARABLE_COUNT_INCONSISTENT",
			detail: String(record.comparableCount),
		})
	}
	if (record.mismatchCount !== 0) {
		reasons.push({
			code: "ALM05_CONTENT_CORRESPONDENCE_MISMATCH_COUNT_INCONSISTENT",
			detail: String(record.mismatchCount),
		})
	}
}

/**
 * Independently derive the campaign outcome from the ACTUAL bound artifact
 * CONTENTS and compare it with the receipt's claims. A digest-correct but
 * failing, empty, malformed, foreign or forged artifact is refused for its own
 * cause; a count-only claim never passes.
 */
export function validateAlm05ReceiptContent(
	input: Alm05ContentValidationInput,
): Alm05ContentValidationResult {
	const reasons: Alm05ContentReason[] = []
	const verifyErrors: Record<string, number> = {}
	const auditFindings: Record<string, number> = {}

	// every required phase must be present and must actually claim nothing it
	// cannot derive — a missing phase here is a structural refusal
	for (const phaseId of ALM05_COMPOSED_PHASE_ROSTER) {
		if (phaseOf(input.receipt, phaseId) === null) {
			reasons.push({ code: "ALM05_CONTENT_PHASE_ABSENT", detail: phaseId })
		}
	}

	const verifyAuditNames = [
		...artifactNamesOf(input.receipt, "MODEL_VERIFY_AUDIT"),
	].filter((name) => name.endsWith(".verify.log") || name.endsWith(".audit.log"))
	// the EXACT required model/oracle/post-restore verify + audit population
	const requiredVerifyAudit = ALM05_PHASE_ARTIFACT_FILES.MODEL_VERIFY_AUDIT.filter(
		(name) => name.endsWith(".verify.log") || name.endsWith(".audit.log"),
	)
	for (const required of requiredVerifyAudit) {
		if (!verifyAuditNames.includes(required)) {
			reasons.push({ code: "ALM05_CONTENT_REQUIRED_VERIFY_AUDIT_ABSENT", detail: required })
		}
	}
	for (const name of verifyAuditNames) {
		if (!requiredVerifyAudit.includes(name)) {
			reasons.push({ code: "ALM05_CONTENT_FOREIGN_VERIFY_AUDIT", detail: name })
		}
	}
	deriveVerifyAudit(
		(name) => input.readArtifact(name),
		verifyAuditNames,
		reasons,
		verifyErrors,
		auditFindings,
	)

	const oracleEmitted = deriveOracle((name) => input.readArtifact(name), reasons)
	const mutantKills = deriveMutants(
		(name) => input.readArtifact(name),
		() => (input.readModelSource === undefined ? null : input.readModelSource()),
		reasons,
	)
	const adverseRefusals = deriveAdverse((name) => input.readArtifact(name), reasons)
	deriveCorrespondence((name) => input.readArtifact(name), reasons)

	// the receipt's CLAIMED oracle set must equal what the artifact content derives
	const oracle = input.receipt.oracle
	const claimedSubkeys =
		oracle !== null && typeof oracle === "object" && Array.isArray((oracle as Record<string, unknown>).subkeys)
			? ((oracle as Record<string, unknown>).subkeys as unknown[])
			: []
	const claimedEmitted = claimedSubkeys
		.map((raw) => (raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : null))
		.filter((raw) => raw !== null && raw.emitted === true)
		.map((raw) => String((raw as Record<string, unknown>).key))
		.sort()
	if (JSON.stringify(claimedEmitted) !== JSON.stringify([...oracleEmitted].sort())) {
		reasons.push({ code: "ALM05_CONTENT_ORACLE_CLAIM_MISMATCH" })
	}

	// the receipt's CLAIMED mutation/adverse sets must equal what the logs derive
	const claimedMutations = Array.isArray(input.receipt.mutations)
		? (input.receipt.mutations as unknown[])
				.map((raw) => (raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : null))
				.filter((raw) => raw !== null && raw.killed === true)
				.map((raw) => String((raw as Record<string, unknown>).id))
				.sort()
		: []
	if (JSON.stringify(claimedMutations) !== JSON.stringify([...mutantKills].sort())) {
		reasons.push({ code: "ALM05_CONTENT_MUTATION_CLAIM_MISMATCH" })
	}
	const claimedAdverse = Array.isArray(input.receipt.adverseControls)
		? (input.receipt.adverseControls as unknown[])
				.map((raw) => (raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : null))
				.filter((raw) => raw !== null && raw.refused === true)
				.map((raw) => String((raw as Record<string, unknown>).id))
				.sort()
		: []
	if (JSON.stringify(claimedAdverse) !== JSON.stringify([...adverseRefusals].sort())) {
		reasons.push({ code: "ALM05_CONTENT_ADVERSE_CLAIM_MISMATCH" })
	}

	return {
		accepted: reasons.length === 0,
		reasons,
		derived: { verifyErrors, auditFindings, oracleEmitted, mutantKills, adverseRefusals },
	}
}
