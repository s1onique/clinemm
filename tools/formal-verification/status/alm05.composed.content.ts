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
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_ORACLE_SUBKEYS,
	type Alm05ComposedPhaseId,
} from "../verification/alm05.composed.campaign.ts"

export interface Alm05ContentReason {
	readonly code: string
	readonly detail?: string
}

export interface Alm05ContentValidationInput {
	/** The receipt object under validation (already structurally parsed). */
	readonly receipt: Readonly<Record<string, unknown>>
	/** Reads the ACTUAL artifact bytes by repository-relative path. */
	readonly readArtifact: (absoluteArtifactName: string) => string | null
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
	const counts = new Map<string, number>()
	for (const line of text.split(/\r?\n/)) {
		if (line.trim().length === 0) continue
		const cells = line.split("\t")
		if (cells.length < 2) continue
		const name = cells[0]!
		counts.set(name, (counts.get(name) ?? 0) + 1)
	}
	const emitted: string[] = []
	for (const required of ALM05_ORACLE_SUBKEYS) {
		const count = counts.get(required) ?? 0
		if (count === 0) reasons.push({ code: "ALM05_CONTENT_ORACLE_SUBKEY_ABSENT", detail: required })
		else if (count > 1) reasons.push({ code: "ALM05_CONTENT_ORACLE_SUBKEY_DUPLICATE", detail: required })
		else emitted.push(required)
	}
	for (const name of counts.keys()) {
		if (!(ALM05_ORACLE_SUBKEYS as readonly string[]).includes(name)) {
			reasons.push({ code: "ALM05_CONTENT_ORACLE_FOREIGN_ROW", detail: name })
		}
	}
	return emitted
}

/** Derive the intended-postcondition kill set from the ACTUAL mutant logs. */
function deriveMutants(
	read: (name: string) => string | null,
	reasons: Alm05ContentReason[],
): readonly string[] {
	const kills: string[] = []
	for (const id of ALM05_MUTATION_IDS) {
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
		const summary = SUMMARY_RE.exec(text)
		if (summary !== null && Number.parseInt(summary[2]!, 10) === 0) {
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
		const joined = errorLines.join("\n")
		if (SYNTAX_LIKE_RE.test(joined)) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_NOT_SEMANTIC", detail: id })
			continue
		}
		if (!/postcondition/i.test(joined)) {
			reasons.push({ code: "ALM05_CONTENT_MUTANT_WRONG_CAUSE", detail: id })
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
	const comparisons = Array.isArray(record.comparisons) ? (record.comparisons as unknown[]) : []
	if (comparisons.length === 0) {
		reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_COMPARISON_LIST_ABSENT" })
	}
	for (const raw of comparisons) {
		if (raw === null || typeof raw !== "object") {
			reasons.push({ code: "ALM05_CONTENT_CORRESPONDENCE_MALFORMED" })
			continue
		}
		const entry = raw as Record<string, unknown>
		if (entry.equal !== true) {
			reasons.push({
				code: "ALM05_CONTENT_CORRESPONDENCE_MISMATCH",
				detail: `${String(entry.arm)}:${String(entry.key)}`,
			})
		}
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
	deriveVerifyAudit(
		(name) => input.readArtifact(name),
		verifyAuditNames,
		reasons,
		verifyErrors,
		auditFindings,
	)

	const oracleEmitted = deriveOracle((name) => input.readArtifact(name), reasons)
	const mutantKills = deriveMutants((name) => input.readArtifact(name), reasons)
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
