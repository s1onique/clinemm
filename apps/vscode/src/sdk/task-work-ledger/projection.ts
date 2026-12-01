/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — operator projection and the
 * model-facing suffix (W9 / T21).
 *
 * Two hard rules encoded here:
 *
 *  1. The CANONICAL ledger lives in durable state. What the model sees is a
 *     bounded, DERIVED projection; it is never authoritative and is never read
 *     back to reconstruct engineering state.
 *  2. The projection is projected at a protocol-safe INCREMENTAL SUFFIX
 *     boundary. `applyLedgerSuffix` can only append: the cached system-prompt
 *     prefix is returned byte-identical, so a ledger update never displaces the
 *     provider's cached prefix merely to change the active objective.
 */

import { readSemanticAttestationEnvironmentOverride, readTaskWorkLedgerEnvironmentOverride } from "./activation-policy"
import type { TWLProjectionJson } from "./elm-bridge"

/** Hard bound on the derived projection (characters). */
export const TWL_PROJECTION_MAX_CHARS = 1200

/**
 * The explicit operator opt-in for TWL.
 *
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01: this is the ENVIRONMENT-level answer only —
 * it is NOT the effective execution policy. A model-specific activation default
 * can enable TWL without this switch, so any decision about whether an activation
 * actually runs the ledger must go through `resolveEffectiveExecutionPolicy` /
 * `resolveSessionExecutionPolicy` in `./activation-policy`.
 *
 * Kept (and kept compatible) because existing callers and dogfood tooling ask the
 * pure environment question, and because a caller with no model identity resolves
 * to exactly this answer.
 */
export function isTaskWorkLedgerEnabled(): boolean {
	return readTaskWorkLedgerEnvironmentOverride() === true
}

/**
 * The explicit TWL DOGFOOD opt-in for evidence-backed MODEL ATTESTATION of
 * semantic obligations.
 *
 * This is the HOST establishing the effective completion policy BEFORE model
 * execution. It is deliberately a separate switch from the ledger opt-in: enabling
 * the ledger must not silently authorize the model to dispose of semantic
 * obligations, and the model can never grant itself this authority (no operation
 * carries a policy field).
 *
 * When it is OFF the ledger is `host_verification_only` and a semantic obligation
 * stays outstanding — truthfully incomplete — instead of being attested.
 */
export function isSemanticAttestationAuthorized(): boolean {
	return readSemanticAttestationEnvironmentOverride() === true
}

function truncate(value: string, limit: number): string {
	return value.length <= limit ? value : `${value.slice(0, Math.max(0, limit - 3))}...`
}

/**
 * Render the bounded suffix. Returns an empty string when there is nothing
 * useful to say, so a ledger with no active work adds no bytes at all.
 */
export function renderLedgerSuffix(projection: TWLProjectionJson): string {
	const lines: string[] = ["[TASK WORK LEDGER]"]
	if (projection.activeObjective) {
		lines.push(`objective: ${truncate(projection.activeObjective.replace(/\s+/g, " ").trim(), 240)}`)
	}
	if (projection.currentItem) {
		lines.push(`current: ${truncate(projection.currentItem.replace(/\s+/g, " ").trim(), 160)}`)
	}
	lines.push(
		`verified=${projection.verifiedCount} attested=${projection.attestedCount} outstanding=${projection.outstandingCount} blocked=${projection.blockedCount}`,
	)
	if (projection.completionPolicy === "semantic_attestation_authorized") {
		lines.push("policy: semantic attestation authorized (evidence-backed, model-attested, NOT host-verified)")
	}
	if (projection.currentCheckpoint) {
		lines.push(`checkpoint: ${truncate(projection.currentCheckpoint.replace(/\s+/g, " ").trim(), 200)}`)
	}
	if (projection.suspended) {
		lines.push("state: suspended (explicit resume required)")
	}
	if (projection.terminal) {
		lines.push(`terminal: ${projection.terminal}`)
	}
	if (projection.mandatoryOutstanding.length > 0) {
		lines.push(`remaining: ${truncate(projection.mandatoryOutstanding.join(", "), 320)}`)
	}
	return truncate(lines.join("\n"), TWL_PROJECTION_MAX_CHARS)
}

/**
 * Append the projection to an existing prefix.
 *
 * The prefix is preserved EXACTLY (no reordering, no rewriting of the preamble,
 * no touching of earlier messages). This is the wire-boundary guarantee T21
 * exercises.
 */
export function applyLedgerSuffix(prefix: string, projection: TWLProjectionJson): string {
	const suffix = renderLedgerSuffix(projection)
	if (suffix.length === 0) {
		return prefix
	}
	if (prefix.length === 0) {
		return suffix
	}
	return `${prefix}\n\n${suffix}`
}
