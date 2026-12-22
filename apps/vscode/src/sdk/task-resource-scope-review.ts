/**
 * ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
 *
 * The host-owned, operator-controlled TASK-RESOURCE SCOPE REVIEW lifecycle.
 *
 * WHY IT EXISTS
 * -------------
 * AA-05-06/AA-05-07 established that a read-only inspection of a SIBLING
 * repository (the I01/I02 asks) had no operator-facing way to record an
 * explicit, inspectable decision about the proposed resource scope. The only
 * session-scoped control was `SessionAutoApprovalOverride` (`none` | `all`),
 * which is an EXECUTION control: the operator could either grant nothing or
 * grant everything, never "this read-only inspection of this repository".
 *
 * WHAT IT IS
 * ----------
 * A truthful record of an OPERATOR DECISION about a proposed read-only
 * resource scope, bound to the task and owner that actually exist, projected
 * so the operator can see: the repository LABEL (never a filesystem path), the
 * operation category, the active task/owner, the consent state, and whether
 * the accepted scope is ACTUALLY ENFORCEABLE right now.
 *
 * WHAT IT IS NOT
 * --------------
 * AN ACCEPTED REVIEW RECORD IS NOT AN EXECUTION GRANT AND NOT AN ACCESS GRANT.
 *
 *   - A proposal, review record, diagnostic, repository reference, command
 *     text, parsed command structure or previous successful execution can never
 *     create consent. Consent exists only because the OPERATOR took an
 *     explicit decision at the trusted review boundary.
 *   - A proposed resource is not an approved root. Nothing here widens an
 *     approved root set, infers a path, grants a wildcard or inherits a
 *     sibling directory.
 *   - No permission-bearing field exists in the projection, which never admits
 *     resource access or execution. `SessionAutoApprovalOverride` ALL/none
 *     semantics, the shell evaluator, the ASK->ALLOW lattice and every
 *     containment obligation are unchanged.
 *   - Enforceability is INDEPENDENTLY established. Where no qualified read
 *     boundary exists for the exact requested operation (the incumbent
 *     production case for a sibling repository: `scoped_integrity_verify`
 *     fails closed with `authority_unbound` per AA-05-02-C2, and the session
 *     read authority is bound to the task-authorized cwd), the review states
 *     `NOT_CURRENTLY_ENFORCEABLE` and performs NOTHING.
 *   - The review never discloses resource contents, environment fields or
 *     unrestricted filesystem paths: only the operator-supplied label and the
 *     minimal schema below.
 */

/**
 * Where a proposal came from. Only `operator_ui` is a trusted review-boundary
 * origin; every other origin is untrusted and can never establish consent, no
 * matter what text it carries.
 */
export type TaskResourceReviewOrigin =
	| "operator_ui"
	| "model_output"
	| "command_text"
	| "repository_reference"
	| "parsed_command_structure"
	| "toolchain_diagnostic"
	| "prior_successful_execution"

/**
 * The operation category of a proposed task-resource scope. ONLY
 * `read_only_repository_inspection` is in scope for this review. Writes,
 * deletes, scripts, external network requests, credentials, subprocesses and
 * arbitrary Git operations are recorded as OUT OF SCOPE and never consented
 * here: they remain governed by the incumbent execution authorization.
 */
export type TaskResourceOperationCategory =
	| "read_only_repository_inspection"
	| "write"
	| "delete"
	| "script_execution"
	| "external_network_request"
	| "credential_access"
	| "subprocess"
	| "git_operation"
	| "unknown"

/** The single in-scope operation category. */
export const READ_ONLY_REPOSITORY_INSPECTION: TaskResourceOperationCategory = "read_only_repository_inspection"

/**
 * The operator-visible consent state of ONE proposal.
 *
 * `PROPOSED_UNREVIEWED` is NOT consent. `OPERATOR_ACCEPTED` records an explicit
 * operator decision; it is still NOT authority and NOT an admitted occurrence.
 */
export type TaskResourceConsentState =
	| "NONE"
	| "PROPOSED_UNREVIEWED"
	| "OPERATOR_ACCEPTED"
	| "OPERATOR_DECLINED"
	| "OPERATOR_WITHDRAWN"
	| "INVALIDATED"
	| "OUT_OF_SCOPE"

/**
 * Whether the accepted scope can actually be exercised by an EXISTING
 * qualified read boundary. Kept strictly separate from consent: an accepted,
 * unenforceable scope stays accepted-but-refused.
 */
export type TaskResourceEnforceability = "NOT_CURRENTLY_ENFORCEABLE" | "QUALIFIED_READ_BOUNDARY_AVAILABLE"

/** The operator decision kinds this review lifecycle supports. */
export type OperatorResourceReviewDecisionKind = "accept" | "decline" | "withdraw"

/** Minimal identity of the active task/owner, read from the incumbent host. */
export interface TaskResourceOwnerIdentity {
	readonly sessionId: string
	readonly taskId: string | undefined
}

/** The input of a resource-scope PROPOSAL. Never consent by itself. */
export interface TaskResourceScopeProposalInput {
	/** Opaque, host-minted proposal identity. */
	readonly proposalId: string
	readonly taskId: string
	readonly ownerId: string
	/**
	 * The operator-facing repository LABEL (e.g. a repository name). Never a
	 * filesystem path, never file contents.
	 */
	readonly repositoryLabel: string
	readonly operation: TaskResourceOperationCategory
	readonly origin: TaskResourceReviewOrigin
}

/**
 * An EXPLICIT operator decision delivered at the trusted review boundary (the
 * operator UI -> host RPC seam). It names the proposal it decides and the
 * identity the operator saw, so a stale or foreign decision cannot attach.
 */
export interface OperatorResourceReviewDecision {
	readonly proposalId: string
	readonly taskId: string
	readonly ownerId: string
	readonly kind: OperatorResourceReviewDecisionKind
	/** The proposal epoch the operator's decision was rendered against. */
	readonly expectedEpoch: number
}

/**
 * The operator-visible projection of one review. This is the ONLY shape the UI
 * or an RPC may surface: it carries NO permission-bearing field, NO resource
 * content, NO environment field and NO unrestricted filesystem path.
 */
export interface TaskResourceScopeReviewProjection {
	readonly proposalId: string
	/** The operator-facing repository label. */
	readonly repositoryLabel: string
	readonly operation: TaskResourceOperationCategory
	readonly taskId: string
	readonly ownerId: string
	readonly consentState: TaskResourceConsentState
	readonly enforceability: TaskResourceEnforceability
	/** Static operator-facing explanation. Never a claim of access. */
	readonly detail: string
	/** Always false: a review record never admits execution. */
	readonly admitsExecution: false
	/** Always false: a review record never admits a resource access. */
	readonly admitsResourceAccess: false
	/** Monotonic epoch of the record this projection was rendered from. */
	readonly epoch: number
}

/** Per-proposal host-held record. */
interface TaskResourceScopeReviewRecord {
	proposalId: string
	taskId: string
	ownerId: string
	repositoryLabel: string
	operation: TaskResourceOperationCategory
	origin: TaskResourceReviewOrigin
	consentState: TaskResourceConsentState
	epoch: number
	/** How many explicit operator decisions this record has actually accepted. */
	decisionCount: number
	enforceability: TaskResourceEnforceability
	detail: string
}

const DETAIL_UNREVIEWED =
	"A read-only resource scope has been proposed and has NOT been reviewed. No consent exists and no resource access is performed."
const DETAIL_ACCEPTED_UNENFORCEABLE =
	"The operator accepted this read-only scope. No qualified read boundary is established for this resource, so the scope is NOT currently enforceable and the requested read is NOT performed."
const DETAIL_ACCEPTED_ENFORCEABLE =
	"The operator accepted this read-only scope and an existing qualified read boundary covers it. Acceptance is still not itself an execution grant; the incumbent boundary decides any actual read."
const DETAIL_DECLINED =
	"The operator declined this read-only resource scope. No consent exists and no resource access is performed."
const DETAIL_WITHDRAWN =
	"The operator withdrew consent for this read-only resource scope. No consent exists and no resource access is performed."
const DETAIL_INVALIDATED =
	"This review no longer applies (its task, owner or proposal epoch changed). No consent exists and no resource access is performed."
const DETAIL_OUT_OF_SCOPE =
	"This proposed operation is outside the read-only resource scope review. It remains governed by the incumbent execution authorization and no consent is recorded here."
const DETAIL_NONE = "No read-only resource scope proposal exists for this task and owner. No consent exists."

/** Origins that are NOT the trusted operator review boundary. */
const UNTRUSTED_ORIGINS: ReadonlySet<TaskResourceReviewOrigin> = new Set<TaskResourceReviewOrigin>([
	"model_output",
	"command_text",
	"repository_reference",
	"parsed_command_structure",
	"toolchain_diagnostic",
	"prior_successful_execution",
])

/**
 * Host-supplied, INDEPENDENTLY established enforceability facts.
 *
 * The default (used by production until a qualified boundary is proven for the
 * exact operation) answers `NOT_CURRENTLY_ENFORCEABLE`. The review never
 * infers enforceability from workspace trust, ordinary filesystem access, a
 * model claim, a platform name or the presence of a containment backend.
 */
export interface TaskResourceScopeReviewStoreOptions {
	/**
	 * Incumbent active-owner resolver: the same `{ sessionId, taskId }` identity
	 * the read-only `scoped_integrity_verify` adapter consumes. A missing/empty
	 * task or owner identity fails closed.
	 */
	readonly resolveActiveOwner?: () => TaskResourceOwnerIdentity | undefined
	/**
	 * Independent enforceability resolver. MUST answer from an already-qualified
	 * enforcement boundary; the production default answers
	 * `NOT_CURRENTLY_ENFORCEABLE`.
	 */
	readonly resolveEnforceability?: (proposal: {
		readonly taskId: string
		readonly ownerId: string
		readonly operation: TaskResourceOperationCategory
		readonly repositoryLabel: string
	}) => TaskResourceEnforceability
}

function nonEmpty(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0
}

/**
 * The host-owned review lifecycle.
 *
 * Deliberately ephemeral (like the incumbent `SessionAutoApprovalStore`
 * override): a review is bound to a live task/owner, and a restart or an owner
 * switch cannot resurrect it. There is NO persistence path and NO path from
 * this store into any execution or access decision.
 */
export class TaskResourceScopeReviewStore {
	private readonly records = new Map<string, TaskResourceScopeReviewRecord>()
	private readonly options: TaskResourceScopeReviewStoreOptions
	private generation = 0

	constructor(options: TaskResourceScopeReviewStoreOptions = {}) {
		this.options = options
	}

	/** Monotonic epoch source; bumped on every accepted state transition. */
	private bump(): number {
		this.generation += 1
		return this.generation
	}

	/** Current active task/owner identity, resolved from the incumbent host. */
	resolveActiveIdentity(): TaskResourceOwnerIdentity | undefined {
		try {
			const owner = this.options.resolveActiveOwner?.()
			if (!owner || !nonEmpty(owner.sessionId) || !nonEmpty(owner.taskId)) return undefined
			return owner
		} catch {
			return undefined
		}
	}

	private projectRecord(record: TaskResourceScopeReviewRecord): TaskResourceScopeReviewProjection {
		return {
			proposalId: record.proposalId,
			repositoryLabel: record.repositoryLabel,
			operation: record.operation,
			taskId: record.taskId,
			ownerId: record.ownerId,
			consentState: record.consentState,
			enforceability: record.enforceability,
			detail: record.detail,
			admitsExecution: false,
			admitsResourceAccess: false,
			epoch: record.epoch,
		}
	}

	/**
	 * Record a resource-scope PROPOSAL. Never consent.
	 *
	 * A proposal is only recorded against the CURRENTLY active task/owner: a
	 * proposal that names some other task or owner is refused (no record), so a
	 * foreign/duplicate proposal cannot smuggle scope onto another task.
	 */
	propose(input: TaskResourceScopeProposalInput): TaskResourceScopeReviewProjection {
		const active = this.resolveActiveIdentity()
		const proposalId = input?.proposalId
		const taskId = input?.taskId
		const ownerId = input?.ownerId

		if (
			!nonEmpty(proposalId) ||
			!nonEmpty(taskId) ||
			!nonEmpty(ownerId) ||
			!active ||
			active.taskId !== taskId ||
			active.sessionId !== ownerId
		) {
			return this.emptyProjection(proposalId, input?.repositoryLabel, input?.operation, taskId, ownerId, DETAIL_NONE)
		}

		// A proposal for another operation category is recorded as OUT_OF_SCOPE:
		// the operator sees the refusal, and nothing is consented.
		if (input.operation !== READ_ONLY_REPOSITORY_INSPECTION) {
			const epoch = this.bump()
			const record: TaskResourceScopeReviewRecord = {
				proposalId: proposalId.trim(),
				taskId,
				ownerId,
				repositoryLabel: input.repositoryLabel,
				operation: input.operation,
				origin: input.origin,
				consentState: "OUT_OF_SCOPE",
				epoch,
				decisionCount: 0,
				enforceability: "NOT_CURRENTLY_ENFORCEABLE",
				detail: DETAIL_OUT_OF_SCOPE,
			}
			this.records.set(record.proposalId, record)
			return this.projectRecord(record)
		}

		// A re-proposal of an existing id is the SAME proposal: it never upgrades
		// a recorded decision, and an accepted scope stays accepted until the
		// operator withdraws it or the identity changes. A re-proposal whose
		// origin is untrusted cannot create or refresh consent either.
		const existing = this.records.get(proposalId.trim())
		if (existing && existing.taskId === taskId && existing.ownerId === ownerId) {
			return this.projectRecord(existing)
		}

		const epoch = this.bump()
		const enforceability = this.resolveEnforceability(input)
		const record: TaskResourceScopeReviewRecord = {
			proposalId: proposalId.trim(),
			taskId,
			ownerId,
			repositoryLabel: input.repositoryLabel,
			operation: input.operation,
			origin: input.origin,
			consentState: "PROPOSED_UNREVIEWED",
			epoch,
			decisionCount: 0,
			enforceability,
			detail: DETAIL_UNREVIEWED,
		}
		this.records.set(record.proposalId, record)
		return this.projectRecord(record)
	}

	/**
	 * Apply an EXPLICIT OPERATOR DECISION at the trusted review boundary.
	 *
	 * Fail-closed rules:
	 *   - a decision whose named identity does not match the CURRENTLY active
	 *     identity (or the record's own identity) is ignored: a missing, stale
	 *     or foreign decision cannot establish consent;
	 *   - a stale decision (epoch mismatch) is ignored and changes nothing;
	 *   - a duplicate decision cannot add a second decision occurrence;
	 *   - a decision on an OUT_OF_SCOPE / INVALIDATED proposal cannot consent.
	 */
	decide(decision: OperatorResourceReviewDecision): TaskResourceScopeReviewProjection {
		const proposalId = nonEmpty(decision?.proposalId) ? decision.proposalId.trim() : ""
		const record = proposalId ? this.records.get(proposalId) : undefined
		if (!record) {
			return this.emptyProjection(proposalId, undefined, undefined, decision?.taskId, decision?.ownerId, DETAIL_NONE)
		}

		const active = this.resolveActiveIdentity()
		const identityMatches =
			!!active &&
			active.taskId === decision.taskId &&
			active.sessionId === decision.ownerId &&
			decision.taskId === record.taskId &&
			decision.ownerId === record.ownerId

		if (!identityMatches) {
			// A mismatched/missing/foreign decision cannot establish consent, and
			// it does not resurrect an older one.
			return this.projectRecord(record)
		}

		if (record.consentState === "OUT_OF_SCOPE") {
			return this.projectRecord(record)
		}

		if (decision.expectedEpoch !== record.epoch) {
			// Stale decision: the operator's view no longer matches the record.
			return this.projectRecord(record)
		}

		const kind = decision.kind
		if (kind !== "accept" && kind !== "decline" && kind !== "withdraw") {
			return this.projectRecord(record)
		}

		// Withdrawal is the only decision valid from an ACCEPTED record; a
		// declined record is terminal for this proposal (a fresh review needs a
		// fresh proposal id). Duplicate decisions are idempotent no-ops: they add
		// no consent occurrence and no admission.
		if (kind === "accept") {
			if (record.consentState === "OPERATOR_ACCEPTED") return this.projectRecord(record)
			if (record.consentState !== "PROPOSED_UNREVIEWED" && record.consentState !== "INVALIDATED") {
				return this.projectRecord(record)
			}
			return this.transition(record, "OPERATOR_ACCEPTED", this.acceptDetail(record.enforceability))
		}
		if (kind === "decline") {
			if (record.consentState === "OPERATOR_DECLINED") return this.projectRecord(record)
			if (record.consentState !== "PROPOSED_UNREVIEWED") return this.projectRecord(record)
			return this.transition(record, "OPERATOR_DECLINED", DETAIL_DECLINED)
		}
		// withdraw
		if (record.consentState === "OPERATOR_WITHDRAWN") return this.projectRecord(record)
		if (record.consentState !== "OPERATOR_ACCEPTED") return this.projectRecord(record)
		return this.transition(record, "OPERATOR_WITHDRAWN", DETAIL_WITHDRAWN)
	}

	/**
	 * Invalidate every review whose task/owner is no longer the active one.
	 * Called on owner switch and task completion/settlement: consent recorded
	 * for a previous task/owner never applies to the next one.
	 */
	invalidateStale(): void {
		const active = this.resolveActiveIdentity()
		for (const record of this.records.values()) {
			const matches = !!active && active.taskId === record.taskId && active.sessionId === record.ownerId
			if (!matches && record.consentState !== "INVALIDATED" && record.consentState !== "OUT_OF_SCOPE") {
				record.epoch = this.bump()
				record.consentState = "INVALIDATED"
				record.detail = DETAIL_INVALIDATED
			}
		}
	}

	/** Read the current projection of one proposal. */
	inspect(proposalId: string): TaskResourceScopeReviewProjection {
		const record = nonEmpty(proposalId) ? this.records.get(proposalId.trim()) : undefined
		if (!record) return this.emptyProjection(proposalId, undefined, undefined, undefined, undefined, DETAIL_NONE)
		return this.projectRecord(record)
	}

	/** Every projection, for an operator-facing list. */
	inspectAll(): TaskResourceScopeReviewProjection[] {
		return [...this.records.values()].map((record) => this.projectRecord(record))
	}

	/**
	 * Drop every record (task completion / host dispose). Consent never
	 * survives the task it was bound to.
	 */
	clear(): void {
		this.records.clear()
		this.bump()
	}

	private resolveEnforceability(input: TaskResourceScopeProposalInput): TaskResourceEnforceability {
		try {
			const verdict = this.options.resolveEnforceability?.({
				taskId: input.taskId,
				ownerId: input.ownerId,
				operation: input.operation,
				repositoryLabel: input.repositoryLabel,
			})
			return verdict === "QUALIFIED_READ_BOUNDARY_AVAILABLE"
				? "QUALIFIED_READ_BOUNDARY_AVAILABLE"
				: "NOT_CURRENTLY_ENFORCEABLE"
		} catch {
			return "NOT_CURRENTLY_ENFORCEABLE"
		}
	}

	private acceptDetail(enforceability: TaskResourceEnforceability): string {
		return enforceability === "QUALIFIED_READ_BOUNDARY_AVAILABLE"
			? DETAIL_ACCEPTED_ENFORCEABLE
			: DETAIL_ACCEPTED_UNENFORCEABLE
	}

	private transition(
		record: TaskResourceScopeReviewRecord,
		consentState: TaskResourceConsentState,
		detail: string,
	): TaskResourceScopeReviewProjection {
		record.epoch = this.bump()
		record.consentState = consentState
		record.detail = detail
		record.decisionCount += 1
		return this.projectRecord(record)
	}

	private emptyProjection(
		proposalId: string | undefined,
		repositoryLabel: string | undefined,
		operation: TaskResourceOperationCategory | undefined,
		taskId: string | undefined,
		ownerId: string | undefined,
		detail: string,
	): TaskResourceScopeReviewProjection {
		return {
			proposalId: nonEmpty(proposalId) ? proposalId.trim() : "",
			repositoryLabel: typeof repositoryLabel === "string" ? repositoryLabel : "",
			operation: operation ?? "unknown",
			taskId: nonEmpty(taskId) ? taskId : "",
			ownerId: nonEmpty(ownerId) ? ownerId : "",
			consentState: "NONE",
			enforceability: "NOT_CURRENTLY_ENFORCEABLE",
			detail,
			admitsExecution: false,
			admitsResourceAccess: false,
			epoch: this.generation,
		}
	}
}

/**
 * True ONLY for an origin that is the trusted operator review boundary. Exposed
 * so a caller can never accidentally treat model/command/diagnostic text as an
 * operator decision.
 */
export function isOperatorReviewBoundaryOrigin(origin: TaskResourceReviewOrigin): boolean {
	return !UNTRUSTED_ORIGINS.has(origin)
}

/**
 * The raw operator-boundary request, exactly as the operator (webview) RPC
 * delivers it. Deliberately carries NO model origin.
 */
export interface OperatorReviewBoundaryRequest {
	readonly action: string
	readonly proposalId?: string
	readonly taskId?: string
	readonly ownerId?: string
	readonly repositoryLabel?: string
	readonly operation?: string
	readonly expectedEpoch?: number
}

/**
 * The single action-dispatch seam of the operator review boundary.
 *
 * `propose` records a proposal (never consent); `accept` / `decline` /
 * `withdraw` apply the operator's explicit decision; anything else reads the
 * projection back. This function never returns or mutates any execution,
 * approval, root-set or containment state.
 */
export function applyOperatorReviewBoundaryAction(
	store: TaskResourceScopeReviewStore,
	input: OperatorReviewBoundaryRequest,
): TaskResourceScopeReviewProjection {
	// Owner switch / task completion settle: consent bound to a previous
	// task/owner never applies to the next one.
	store.invalidateStale()

	const action = typeof input?.action === "string" ? input.action.trim() : ""
	const proposalId = typeof input?.proposalId === "string" ? input.proposalId.trim() : ""

	if (action === "propose") {
		const operation = (
			typeof input?.operation === "string" && input.operation.trim().length > 0
				? input.operation.trim()
				: READ_ONLY_REPOSITORY_INSPECTION
		) as TaskResourceOperationCategory
		return store.propose({
			proposalId,
			taskId: typeof input?.taskId === "string" ? input.taskId : "",
			ownerId: typeof input?.ownerId === "string" ? input.ownerId : "",
			repositoryLabel: typeof input?.repositoryLabel === "string" ? input.repositoryLabel : "",
			operation,
			origin: "operator_ui",
		})
	}

	if (action === "accept" || action === "decline" || action === "withdraw") {
		return store.decide({
			proposalId,
			taskId: typeof input?.taskId === "string" ? input.taskId : "",
			ownerId: typeof input?.ownerId === "string" ? input.ownerId : "",
			kind: action as OperatorResourceReviewDecisionKind,
			expectedEpoch: typeof input?.expectedEpoch === "number" ? input.expectedEpoch : Number.NaN,
		})
	}

	return store.inspect(proposalId)
}
