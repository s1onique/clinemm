/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — THE HOST-OWNED,
 * TASK-SCOPED CAPABILITY GRANT for the read-only `inspect_task_evidence` view.
 *
 * WHAT THIS IS. A small, in-process, HOST-OWNED registry of explicit operator
 * grants. A grant is bound to ONE task identity and ONE view category, and it
 * authorizes nothing at all unless the `task-evidence-view` feature is enabled
 * AND the grant is still active (not revoked, not expired, matching task).
 *
 * WHAT IT IS NOT.
 *   - NOT a second permission engine: it is one narrow record keyed by the
 *     incumbent session identity, released with the session binding exactly
 *     like the incumbent operator authorizations;
 *   - NOT inferred authority: enabling the feature flag alone is NOT a grant,
 *     task `ALL` is NOT a grant, the presence of files is NOT a grant and no
 *     model argument can create one — only the host records here, through the
 *     trusted operator ingress (`task-evidence-grant-ingress.ts`);
 *   - NOT a capability: it can never produce a write, approval, execution,
 *     renewal or settlement right.
 */

import { isTaskEvidenceViewCategory, type TaskEvidenceGrantState, type TaskEvidenceViewCategory } from "./task-evidence-view"

/** Bounded registry ceiling: a handful of tasks, never a corpus. */
export const TASK_EVIDENCE_VIEW_MAX_GRANTS = 32

/** One active/revoked/expired grant for a task. */
export interface TaskEvidenceViewGrant {
	readonly sessionId: string
	/** The committed ledger task identity the grant was recorded against. */
	readonly taskId: string
	/** The SINGLE view category this grant is scoped to. */
	readonly view: TaskEvidenceViewCategory
	/** The operator-facing rationale retained with the grant (diagnostic only). */
	readonly reason: string
	readonly recordedAt: number
	/** Absolute expiry (epoch ms), or null when no expiry was set. */
	readonly expiresAt: number | null
	readonly revoked: boolean
}

export type TaskEvidenceViewGrantRegistrationResult =
	| { readonly kind: "recorded"; readonly sessionId: string; readonly view: TaskEvidenceViewCategory }
	| { readonly kind: "already_applicable"; readonly sessionId: string; readonly view: TaskEvidenceViewCategory }
	| { readonly kind: "refused"; readonly reason: string; readonly detail: string }

const grants = new Map<string, TaskEvidenceViewGrant>()

function normalizeKey(value: unknown): string {
	return typeof value === "string" ? value.trim() : ""
}

/**
 * THE HOST-ONLY RECORDING PRIMITIVE. Production reaches it only through the
 * trusted operator ingress, which resolves the ACTIVE task's committed ledger
 * and a deliberate operator confirmation first. The model never reaches it.
 */
export function recordTaskEvidenceViewGrant(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly view: TaskEvidenceViewCategory
	readonly reason: string
	readonly recordedAt?: number
	readonly expiresAt?: number | null
}): TaskEvidenceViewGrantRegistrationResult {
	const sessionId = normalizeKey(input.sessionId)
	if (sessionId.length === 0) {
		return { kind: "refused", reason: "no_task_named", detail: "The grant names no task, so nothing was recorded." }
	}
	const taskId = normalizeKey(input.taskId)
	if (taskId.length === 0) {
		return {
			kind: "refused",
			reason: "no_task_identity",
			detail: "The grant names no committed task identity, so nothing was recorded.",
		}
	}
	if (!isTaskEvidenceViewCategory(input.view)) {
		return { kind: "refused", reason: "view_not_admitted", detail: "That view category is not admitted." }
	}
	const existing = grants.get(sessionId)
	const now = typeof input.recordedAt === "number" ? input.recordedAt : Date.now()
	if (
		existing !== undefined &&
		!existing.revoked &&
		existing.taskId === taskId &&
		existing.view === input.view &&
		(existing.expiresAt === null || existing.expiresAt > now)
	) {
		return { kind: "already_applicable", sessionId, view: input.view }
	}
	if (!grants.has(sessionId) && grants.size >= TASK_EVIDENCE_VIEW_MAX_GRANTS) {
		return {
			kind: "refused",
			reason: "grant_capacity_exhausted",
			detail: "The grant registry is at its bounded ceiling; release an existing grant first.",
		}
	}
	const expiresAt = typeof input.expiresAt === "number" && Number.isFinite(input.expiresAt) ? input.expiresAt : null
	grants.set(sessionId, {
		sessionId,
		taskId,
		view: input.view,
		reason: typeof input.reason === "string" ? input.reason : "",
		recordedAt: now,
		expiresAt,
		revoked: false,
	})
	return { kind: "recorded", sessionId, view: input.view }
}

/** Read the current grant record for a session (no lifecycle evaluation). */
export function readTaskEvidenceViewGrant(sessionId: unknown): TaskEvidenceViewGrant | undefined {
	const key = normalizeKey(sessionId)
	if (key.length === 0) return undefined
	return grants.get(key)
}

/**
 * ACT-CLINEMM-AA-03-C2 — GRANT LIFECYCLE OCCURRENCE IDENTITY.
 *
 * `true` when `occurrence` is STILL the registry's record for this session.
 * The registry replaces the stored record OBJECT on every lifecycle transition
 * (`recordTaskEvidenceViewGrant` and `revokeTaskEvidenceViewGrant` both store a
 * fresh record) and deletes it on release, so record identity IS the lifecycle
 * occurrence: a revocation, a replacement record or a release taken while an
 * asynchronous operator confirmation is open makes the earlier occurrence stale
 * and that confirmation obsolete.
 *
 * This is the same occurrence-identity discipline the commitment boundary uses
 * for the session binding; it is the incumbent lifecycle authority (this
 * registry) — not a second permission mechanism.
 */
export function isTaskEvidenceViewGrantOccurrenceCurrent(
	sessionId: unknown,
	occurrence: TaskEvidenceViewGrant | undefined,
): boolean {
	return readTaskEvidenceViewGrant(sessionId) === occurrence
}

/** Revoke a task's grant. Returns whether a grant existed. */
export function revokeTaskEvidenceViewGrant(sessionId: unknown): boolean {
	const key = normalizeKey(sessionId)
	const existing = grants.get(key)
	if (existing === undefined) return false
	if (!existing.revoked) grants.set(key, { ...existing, revoked: true })
	return true
}

/** Release a session's grant (binding disposal / test hygiene). */
export function clearTaskEvidenceViewGrants(sessionId: unknown): void {
	const key = normalizeKey(sessionId)
	if (key.length === 0) return
	grants.delete(key)
}

export interface TaskEvidenceViewGrantFacts {
	/** The lifecycle state the authorization decision is taken over. */
	readonly grant: TaskEvidenceGrantState
	/** The grant's scoped view, or null when no grant exists for the task. */
	readonly grantedView: TaskEvidenceViewCategory | null
}

/**
 * Evaluate the grant lifecycle against the CURRENT task identity. A revoked,
 * expired or task-mismatched grant is reported as such — never as active, and
 * never as absent in a way that would hide a refusal cause.
 */
export function resolveTaskEvidenceViewGrantFacts(input: {
	readonly sessionId: unknown
	readonly taskId: string | null
	readonly now?: number
}): TaskEvidenceViewGrantFacts {
	const grant = readTaskEvidenceViewGrant(input.sessionId)
	if (grant === undefined) return { grant: "absent", grantedView: null }
	if (input.taskId !== null && grant.taskId !== input.taskId) {
		return { grant: "task_mismatch", grantedView: grant.view }
	}
	if (grant.revoked) return { grant: "revoked", grantedView: grant.view }
	const now = typeof input.now === "number" ? input.now : Date.now()
	if (grant.expiresAt !== null && now >= grant.expiresAt) {
		return { grant: "expired", grantedView: grant.view }
	}
	return { grant: "active", grantedView: grant.view }
}
