/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — THE PURE
 * AUTHORIZATION AND PROJECTION CONTRACT of the task-scoped evidence view.
 *
 * WHAT THIS IS. The model-facing `inspect_task_evidence` capability answers ONE
 * question about the CURRENT task: "what does my own committed harness
 * evidence truthfully say about what I still owe?" It is a bounded, versioned,
 * READ-ONLY projection over the CURRENT task's committed Task Work Ledger state
 * — never a file read, a session read or a diagnostic dump.
 *
 * WHAT THIS MODULE OWNS. Only the PURE parts: the closed view-category union,
 * the field allowlist, the bounded projection, and the authorization decision
 * over trusted host facts. It touches no filesystem, no session store and no
 * kernel. The host supplies the facts (`task-evidence-tool.ts`).
 *
 * AUTHORITY IS NOT GRANTED HERE. The decision function returns only "admitted"
 * or "refused(reason)"; it can never produce a write, approval, execution,
 * renewal or settlement right. A successful inspection lowers nothing and
 * settles nothing.
 */
import type { TWLSnapshotJson } from "./elm-bridge"

/** Schema tag of the model-facing projection. */
export const TASK_EVIDENCE_VIEW_SCHEMA = "aa03.task-evidence-view.v1" as const

/** Hard bound on how many obligation summaries one view may return. */
export const TASK_EVIDENCE_VIEW_MAX_ITEMS = 24

/**
 * Hard bound on the COMPLETE serialized model-facing response (JavaScript
 * UTF-16 code units — `String.prototype.length`, i.e. exactly what
 * `JSON.stringify` reports). The bound is measured and enforced on the exact
 * response payload the tool returns, INCLUDING its `ok`/`admitted` envelope
 * fields and the `outputChars` field itself.
 */
export const TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS = 4096

/**
 * The CLOSED union of view categories. It is a fixed vocabulary — NOT a
 * resource locator: no path, filename, URL, session id, task id or filter can
 * be supplied by the caller, and task identity is established by the host.
 */
export type TaskEvidenceViewCategory = "ledger_state" | "obligation_summaries" | "qualification_status"

export const TASK_EVIDENCE_VIEW_CATEGORIES: readonly TaskEvidenceViewCategory[] = [
	"ledger_state",
	"obligation_summaries",
	"qualification_status",
]

/** Whether an arbitrary value is one of the admitted view categories. */
export function isTaskEvidenceViewCategory(value: unknown): value is TaskEvidenceViewCategory {
	return typeof value === "string" && (TASK_EVIDENCE_VIEW_CATEGORIES as readonly string[]).includes(value)
}

/**
 * The lifecycle state of a HOST-OWNED capability grant for the current task.
 *
 * The grant is established only by a trusted operator control (see
 * `task-evidence-grant.ts`). Enabling the feature flag alone is NOT a grant.
 */
export type TaskEvidenceGrantState = "absent" | "active" | "revoked" | "expired" | "task_mismatch"

/** The trusted facts the authorization decision is taken over. */
export interface TaskEvidenceViewAuthorityFacts {
	/** The `task-evidence-view` feature is EFFECTIVELY enabled. */
	readonly capabilityEnabled: boolean
	/** The current host task identity is valid and matches the grant scope. */
	readonly taskIdentityValid: boolean
	/** The grant lifecycle state for this task. */
	readonly grant: TaskEvidenceGrantState
	/** The single view category the grant is scoped to (null when no grant). */
	readonly grantedView: TaskEvidenceViewCategory | null
	/** The requested view category, or null when the input named no admitted one. */
	readonly requestedView: TaskEvidenceViewCategory | null
}

/** Stable refusal vocabulary. Safe to return to the model: names no resource. */
export type TaskEvidenceViewRefusalReason =
	| "capability_disabled"
	| "task_identity_invalid"
	| "grant_absent"
	| "grant_revoked"
	| "grant_expired"
	| "grant_task_mismatch"
	| "view_not_admitted"
	| "view_not_granted"

export type TaskEvidenceViewAccessDecision =
	| { readonly admitted: true }
	| { readonly admitted: false; readonly reason: TaskEvidenceViewRefusalReason }

/**
 * THE AUTHORIZATION DECISION.
 *
 * Precedence is frozen (fail closed): capability -> task identity -> grant
 * lifecycle -> view admission -> grant scope. A refused decision never names
 * a resource and never yields data.
 */
export function decideTaskEvidenceViewAccess(facts: TaskEvidenceViewAuthorityFacts): TaskEvidenceViewAccessDecision {
	if (!facts.capabilityEnabled) return { admitted: false, reason: "capability_disabled" }
	if (!facts.taskIdentityValid) return { admitted: false, reason: "task_identity_invalid" }
	if (facts.grant === "absent") return { admitted: false, reason: "grant_absent" }
	if (facts.grant === "revoked") return { admitted: false, reason: "grant_revoked" }
	if (facts.grant === "expired") return { admitted: false, reason: "grant_expired" }
	if (facts.grant === "task_mismatch") return { admitted: false, reason: "grant_task_mismatch" }
	if (facts.requestedView === null) return { admitted: false, reason: "view_not_admitted" }
	if (facts.grantedView === null) return { admitted: false, reason: "grant_absent" }
	if (facts.grantedView !== facts.requestedView) return { admitted: false, reason: "view_not_granted" }
	return { admitted: true }
}

// ---------------------------------------------------------------------------
// Projection (pure, bounded, allowlisted)
// ---------------------------------------------------------------------------

/** Bounded counts over the committed obligation set. */
export interface TaskEvidenceCounts {
	readonly total: number
	readonly verified: number
	readonly attested: number
	readonly withdrawn: number
	readonly outstanding: number
	readonly blocked: number
}

/** `ledger_state` — the committed ledger's revision and lifecycle summary. */
export interface TaskEvidenceLedgerStateView {
	readonly revision: number
	readonly statusKind: string
	readonly terminalReason: string | null
	readonly completionPolicy: string
	readonly suspended: boolean
	readonly activeItemId: string | null
	readonly roundsUsed: number
	readonly roundLimit: number
	readonly counts: TaskEvidenceCounts
	readonly mandatoryOutstandingCount: number
	readonly mandatoryOutstandingItemIds: readonly string[]
}

/** One obligation summary — identity, state and bounded counts ONLY. */
export interface TaskEvidenceObligationSummary {
	readonly itemId: string
	readonly state: string
	readonly parentItemId: string | null
	readonly assuranceRequirement: string
	readonly hasVerificationCondition: boolean
	readonly receiptCount: number
	readonly attestationCount: number
}

/** `obligation_summaries` — bounded per-obligation summaries. */
export interface TaskEvidenceObligationSummariesView {
	readonly itemCount: number
	readonly emittedItemCount: number
	readonly truncated: boolean
	readonly items: readonly TaskEvidenceObligationSummary[]
}

/** `qualification_status` — the host-owned qualification facts, bounded. */
export interface TaskEvidenceQualificationStatusView {
	/** Committed task-level requirement token, or null when not recorded. */
	readonly qualificationRequirement: string | null
	/** Snapshot coverage flag, or null when the snapshot does not carry it. */
	readonly qualificationCoverage: boolean | null
	/** Kernel-exported CURRENT qualification authority outcome, or null. */
	readonly authorityOutcome: string | null
	readonly completionPolicy: string
	readonly counts: TaskEvidenceCounts
}

/** The model-facing, versioned, allowlisted projection. */
export interface TaskEvidenceViewProjection {
	readonly schema: typeof TASK_EVIDENCE_VIEW_SCHEMA
	readonly view: TaskEvidenceViewCategory
	/** The single committed snapshot revision every observation is drawn from. */
	readonly revision: number
	readonly completeness: "complete" | "partial"
	readonly truncated: boolean
	readonly ledgerState?: TaskEvidenceLedgerStateView
	readonly obligationSummaries?: TaskEvidenceObligationSummariesView
	readonly qualificationStatus?: TaskEvidenceQualificationStatusView
	/** Serialized size (characters) so the caller can report output bounds. */
	readonly outputChars: number
}

/**
 * ACT-CLINEMM-AA-03-C1 — THE EXACT MODEL-FACING RESPONSE PAYLOAD.
 *
 * `inspect_task_evidence` returns exactly this object for an admitted view: the
 * `ok`/`admitted` envelope fields followed by the allowlisted projection. It is
 * declared here so the serialized-size bound is measured over the REAL response
 * boundary rather than an intermediate projection.
 */
export interface TaskEvidenceViewAdmittedResponse extends TaskEvidenceViewProjection {
	readonly ok: true
	readonly admitted: true
}

/**
 * THE MEASURED RESPONSE BOUNDARY (ACT-CLINEMM-AA-03-C1, R3).
 *
 * `outputChars` is the serialized size — in UTF-16 code units, exactly what
 * `JSON.stringify` reports — of the COMPLETE model-facing response: the
 * envelope fields, the allowlisted projection AND the `outputChars` field
 * itself. The reported number is therefore truthful, and the fixed point converges
 * because only the digit count of `outputChars` can change the total length.
 */
export function buildTaskEvidenceViewAdmittedResponse(projection: TaskEvidenceViewProjection): TaskEvidenceViewAdmittedResponse {
	const { outputChars: _unusedPlaceholder, ...rest } = projection
	let outputChars = 0
	let response: TaskEvidenceViewAdmittedResponse = { ok: true, admitted: true, ...rest, outputChars }
	for (let pass = 0; pass < 8; pass += 1) {
		const measured = measureTaskEvidenceViewResponseChars(response)
		if (measured === outputChars) break
		outputChars = measured
		response = { ok: true, admitted: true, ...rest, outputChars }
	}
	return response
}

/** The serialized size (UTF-16 code units) of a model-facing response payload. */
export function measureTaskEvidenceViewResponseChars(response: unknown): number {
	return JSON.stringify(response).length
}

/** Derive bounded counts from the committed snapshot's own items. */
function countsFor(items: TWLSnapshotJson["items"]): TaskEvidenceCounts {
	let verified = 0
	let attested = 0
	let withdrawn = 0
	let blocked = 0
	for (const item of items) {
		if (item.state === "verified") verified += 1
		else if (item.state === "attested") attested += 1
		else if (item.state === "withdrawn") withdrawn += 1
		else if (item.state === "blocked") blocked += 1
	}
	const total = items.length
	return {
		total,
		verified,
		attested,
		withdrawn,
		outstanding: Math.max(0, total - verified - attested - withdrawn),
		blocked,
	}
}

function boundedString(value: unknown, max: number): string | null {
	if (typeof value !== "string") return null
	const clean = value.replace(/\s+/g, " ").trim()
	if (clean.length === 0) return null
	return clean.length <= max ? clean : `${clean.slice(0, Math.max(0, max - 3))}...`
}

/**
 * THE PURE PROJECTION.
 *
 * Reads ONLY the committed `TWLSnapshotJson` (ONE revision — no cross-source
 * snapshot is assembled). Emits ONLY allowlisted fields: no free-form record
 * body (title, nextAction, checkpoint summary, account, limitations, evidence
 * refs, verification condition text), no path, no credential/session reference.
 *
 * Facts absent from the snapshot stay `null` (unknown) — never inferred and
 * never promoted into a stronger verification status.
 */
export function projectTaskEvidenceView(snapshot: TWLSnapshotJson, view: TaskEvidenceViewCategory): TaskEvidenceViewProjection {
	const revision = snapshot.revision
	const counts = countsFor(snapshot.items)
	const outstandingIds = snapshot.items
		.filter((item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn")
		.map((item) => item.itemId)

	if (view === "ledger_state") {
		const build = (emittedIdCount: number): TaskEvidenceViewProjection => {
			const ledgerState: TaskEvidenceLedgerStateView = {
				revision,
				statusKind: boundedString(snapshot.status?.kind, 64) ?? "unknown",
				terminalReason: boundedString(snapshot.terminalReason, 96),
				completionPolicy: boundedString(snapshot.completionPolicy, 64) ?? "unknown",
				suspended: snapshot.suspended === true,
				activeItemId: boundedString(snapshot.activeItemId, 96),
				roundsUsed: snapshot.quantum?.roundsUsed ?? 0,
				roundLimit: snapshot.quantum?.roundLimit ?? 0,
				counts,
				mandatoryOutstandingCount: outstandingIds.length,
				mandatoryOutstandingItemIds: outstandingIds.slice(0, emittedIdCount),
			}
			const base: TaskEvidenceViewProjection = {
				schema: TASK_EVIDENCE_VIEW_SCHEMA,
				view,
				revision,
				completeness: outstandingIds.length > emittedIdCount ? "partial" : "complete",
				truncated: outstandingIds.length > emittedIdCount,
				ledgerState,
				outputChars: 0,
			}
			return buildTaskEvidenceViewAdmittedResponse(base)
		}
		// Enforce BOTH bounds honestly: shrink the emitted id list until the
		// serialized projection fits, and report truncation when it was shrunk.
		let emittedIdCount = Math.min(outstandingIds.length, TASK_EVIDENCE_VIEW_MAX_ITEMS)
		let projection = build(emittedIdCount)
		while (projection.outputChars > TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS && emittedIdCount > 0) {
			emittedIdCount -= 1
			projection = build(emittedIdCount)
		}
		return projection
	}

	if (view === "obligation_summaries") {
		const ordered = [...snapshot.items].sort((a, b) => a.itemId.localeCompare(b.itemId))
		const build = (emittedItemCount: number): TaskEvidenceViewProjection => {
			const admitted = ordered.slice(0, emittedItemCount)
			const items: TaskEvidenceObligationSummary[] = admitted.map((item) => ({
				itemId: item.itemId,
				state: item.state,
				parentItemId: item.parentItemId,
				assuranceRequirement: boundedString(item.assuranceRequirement, 64) ?? "unknown",
				hasVerificationCondition: item.verificationCondition !== null,
				receiptCount: item.receipts.length,
				attestationCount: item.attestations.length,
			}))
			const truncated = ordered.length > admitted.length
			const base: TaskEvidenceViewProjection = {
				schema: TASK_EVIDENCE_VIEW_SCHEMA,
				view,
				revision,
				completeness: truncated ? "partial" : "complete",
				truncated,
				obligationSummaries: {
					itemCount: ordered.length,
					emittedItemCount: items.length,
					truncated,
					items,
				},
				outputChars: 0,
			}
			return buildTaskEvidenceViewAdmittedResponse(base)
		}
		// Enforce BOTH the cardinality bound and the serialized size bound; when
		// the size bound forces fewer items, truncation is reported honestly.
		let emittedItemCount = Math.min(ordered.length, TASK_EVIDENCE_VIEW_MAX_ITEMS)
		let projection = build(emittedItemCount)
		while (projection.outputChars > TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS && emittedItemCount > 0) {
			emittedItemCount -= 1
			projection = build(emittedItemCount)
		}
		return projection
	}

	const base: TaskEvidenceViewProjection = {
		schema: TASK_EVIDENCE_VIEW_SCHEMA,
		view,
		revision,
		completeness: "complete",
		truncated: false,
		qualificationStatus: {
			qualificationRequirement: boundedString(snapshot.qualificationRequirement, 96),
			qualificationCoverage: typeof snapshot.qualificationCoverage === "boolean" ? snapshot.qualificationCoverage : null,
			authorityOutcome: boundedString(snapshot.qualificationAuthority?.outcome, 64),
			completionPolicy: boundedString(snapshot.completionPolicy, 64) ?? "unknown",
			counts,
		},
		outputChars: 0,
	}
	return buildTaskEvidenceViewAdmittedResponse(base)
}
