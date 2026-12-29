/**
 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TRUSTED, HOST-BOUND TASK APPLICABILITY DECISION.
 *
 * THE DEFECT THIS CLOSES (R01, P0)
 * --------------------------------
 * Engineering-check applicability was DERIVED FROM CAPABILITY. The one production
 * attach caller passed
 *
 *     engineeringTaskEligible: sessionExecutionPolicy.taskWorkLedger.enabled
 *
 * so the LEDGER CARRIER (a policy capability: "is the ledger switched on?") was
 * silently treated as the TASK DECISION ("does THIS task owe engineering
 * evidence?"). Because a dogfood launch enables the ledger carrier for every
 * model identity it configures, EVERY ordinary conversational task in the
 * dogfood profile was provisioned a MANDATORY engineering obligation, and the
 * product singular/plural compositions did not even consult a task decision at
 * all (measured: a non-engineering task obtained
 * `profile_default_catalog_check` / `profile_default_capability_set`).
 *
 * WHAT THIS MODULE IS
 * -------------------
 * ONE small, typed, host-bound task decision, deliberately SEPARATE from every
 * other authority the system already has:
 *
 *   LEDGER CARRIER           — is the task-work-ledger the owner of engineering state?
 *   POLICY CAPABILITY        — is the qualification machinery reachable at all?
 *   REPOSITORY APPLICABILITY — does this workspace carry the check's artifacts?
 *   CHECK SELECTION          — which catalog identities did the operator name?
 *   ASSURANCE REQUIREMENT    — what evidence would satisfy an obligation?
 *   EXECUTION PERMISSIONS    — what may the runtime actually do?
 *
 * NONE of those is this decision, and this decision is none of those. A matching
 * repository, an enabled ledger, a profile default, a selected check identity, a
 * skill invocation, model text or a mode toggle are NOT positive engineering
 * applicability.
 *
 * WHAT IT REFUSES
 * ---------------
 *   - no prompt substring heuristics;
 *   - no LLM intent classification;
 *   - no model-self-issued engineering authority, and no model-issued withdrawal;
 *   - no derivation from capability, availability, workspace layout or selection.
 *
 * The decision is established at the ACTUAL task start (the authoritative
 * identity boundary) by the operator's own per-task choice or by a trusted host
 * engineering authorization, and it is CONSERVED for the rest of that task
 * occurrence (continuation, restore, re-attach). A new task occurrence is fenced
 * from an earlier occurrence's decision.
 *
 * UNESTABLISHED is NOT a positive engineering grant: an unspecified task must
 * never be presented as an engineering-qualified task, and it therefore receives
 * no automatic engineering check.
 */

/**
 * The closed task-applicability states.
 *
 * `ANSWER_ONLY`   the task is answered conversationally; no repository work is
 *                 owed and no machine check may be scheduled;
 * `READ_ONLY`     the task asks about the repository; real reads are permitted
 *                 (and may evidence repository facts) but no build/check is owed;
 * `ENGINEERING`   the task is positively authorized engineering work;
 * `UNESTABLISHED` nothing established the task kind — NOT an engineering grant.
 */
export type TWLTaskApplicabilityKind = "ANSWER_ONLY" | "READ_ONLY" | "ENGINEERING" | "UNESTABLISHED"

/** Where the task applicability decision came from. */
export type TWLTaskApplicabilitySource =
	/** The operator's own per-task scope choice at task start. */
	| "operator_task_scope"
	/** A trusted host engineering task authorization (e.g. an allocated engineering task). */
	| "host_task_authorization"
	/** Nothing established the task kind: the default, which is NOT an engineering grant. */
	| "unestablished_default"
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): this task occurrence has COMMITTED
	 * durable state, but its task-applicability scope could not be established
	 * (a missing, unreadable, malformed, stale, foreign or impossible durable
	 * record). It is an EXPLICIT UNKNOWN — never the "nothing was established"
	 * default, because relabelling a lost committed scope as a default would
	 * present an unresolved occurrence as if nothing had ever been decided.
	 */
	| "committed_scope_unavailable"

/**
 * THE LEGAL (kind, source) PROVENANCE RELATION of one decision.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2, P0) — THE DEFECT THIS CLOSES.
 *
 * A restored durable record was validated by testing `kind` and `source`
 * INDEPENDENTLY against their closed vocabularies, so a LEGAL-LOOKING but
 * IMPOSSIBLE pair (e.g. `ENGINEERING` + `unestablished_default`) was admitted
 * as a positive engineering grant. The producer relation is data-shaped and
 * frozen here, and a restore accepts ONLY a decision its producer could have
 * produced:
 *
 *   - `operator_task_scope`     — the operator's own per-task choice: any closed
 *                                 kind, including `UNESTABLISHED` for a token the
 *                                 host cannot interpret;
 *   - `host_task_authorization` — the host authorized ENGINEERING work: ONLY
 *                                 `ENGINEERING`;
 *   - `unestablished_default`   — nothing established the kind: ONLY
 *                                 `UNESTABLISHED`;
 *   - `committed_scope_unavailable` — the explicit unknown: ONLY `UNESTABLISHED`.
 */
export function isLegalTaskApplicabilityKindSource(kind: TWLTaskApplicabilityKind, source: TWLTaskApplicabilitySource): boolean {
	switch (source) {
		case "operator_task_scope":
			return kind === "ANSWER_ONLY" || kind === "READ_ONLY" || kind === "ENGINEERING" || kind === "UNESTABLISHED"
		case "host_task_authorization":
			return kind === "ENGINEERING"
		case "unestablished_default":
		case "committed_scope_unavailable":
			return kind === "UNESTABLISHED"
	}
}

/** The bound decision: the state, its provenance and its disclosure travel together. */
export interface TWLTaskApplicabilityDecision {
	readonly kind: TWLTaskApplicabilityKind
	readonly source: TWLTaskApplicabilitySource
	readonly detail: string
}

/**
 * The trusted host inputs for one task's applicability decision.
 *
 * Both are HOST-owned. Neither is reachable from a model turn: `operatorTaskScope`
 * is the operator's own per-task choice at existing task start, and
 * `hostEngineeringAuthorization` is the host's own typed engineering task
 * authorization. Absent both, the task is UNESTABLISHED.
 */
export interface TWLTaskApplicabilityInput {
	/** The operator's explicit per-task scope choice. */
	readonly operatorTaskScope?: TWLTaskApplicabilityKind | undefined
	/** A trusted host engineering task authorization for THIS task. */
	readonly hostEngineeringAuthorization?: boolean | undefined
}

/**
 * The closed operator-facing scope tokens.
 *
 * A typo or a bare truthy token selects NOTHING: it resolves to `UNESTABLISHED`,
 * never to an engineering grant.
 */
const OPERATOR_SCOPE_TOKENS: Readonly<Record<string, TWLTaskApplicabilityKind>> = {
	"answer-only": "ANSWER_ONLY",
	answer_only: "ANSWER_ONLY",
	"read-only": "READ_ONLY",
	read_only: "READ_ONLY",
	engineering: "ENGINEERING",
}

/**
 * Normalise ONE operator per-task scope token through the CLOSED vocabulary.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — the ONE normalisation used by BOTH the
 * operator's own explicit environment override and the operator's explicit
 * per-request `task_scope` on the task-start surface, so the two can never
 * disagree about what a token means.
 *
 * TRI-state reading by DATA SHAPE (never by provider or surface identity):
 *
 *   - `undefined` — ABSENT (not a string, or blank): no per-task choice was
 *     made, so the next authority (a trusted host engineering authorization)
 *     decides;
 *   - a closed token — the operator's explicit per-task scope;
 *   - anything else — `UNESTABLISHED`: a token the host cannot interpret grants
 *     no engineering applicability.
 */
export function normalizeOperatorTaskScopeToken(raw: unknown): TWLTaskApplicabilityKind | undefined {
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	return OPERATOR_SCOPE_TOKENS[value] ?? "UNESTABLISHED"
}

/**
 * Read the operator's per-task scope choice as a TRI-state reading.
 *
 *   - `undefined` — ABSENT (unset or blank): no per-task choice was made, so the
 *     next authority (a trusted host engineering authorization) decides;
 *   - a closed token — the operator's explicit per-task scope;
 *   - anything else — `UNESTABLISHED`: a token the host cannot interpret grants
 *     no engineering applicability.
 */
export function readOperatorTaskScopeOverride(env: NodeJS.ProcessEnv = process.env): TWLTaskApplicabilityKind | undefined {
	return normalizeOperatorTaskScopeToken(env.CLINEMM_TWL_TASK_SCOPE)
}

/**
 * Resolve the task applicability decision for one task occurrence.
 *
 * PRECEDENCE (frozen):
 *
 *   1. the operator's explicit per-task scope choice;
 *   2. a trusted host engineering task authorization (ENGINEERING);
 *   3. UNESTABLISHED — the default, which is NOT an engineering grant.
 *
 * Total apart from reading the (read-only) environment. It never reads a prompt,
 * a model turn, a repository layout or any capability bit.
 */
export function resolveTaskApplicability(
	input: TWLTaskApplicabilityInput = {},
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	const override = input.operatorTaskScope ?? readOperatorTaskScopeOverride(env)
	if (override !== undefined) {
		return {
			kind: override,
			source: "operator_task_scope",
			detail: `the operator selected the per-task scope ${override} for this task`,
		}
	}
	if (input.hostEngineeringAuthorization === true) {
		return {
			kind: "ENGINEERING",
			source: "host_task_authorization",
			detail: "the host authorized this task as positively authorized engineering work",
		}
	}
	return {
		kind: "UNESTABLISHED",
		source: "unestablished_default",
		detail: "nothing established the kind of this task; an unestablished task is not an engineering qualification and receives no automatic engineering check",
	}
}

/**
 * Whether this decision is a POSITIVE engineering applicability grant.
 *
 * TRUE for `ENGINEERING` only. A matching repository, an enabled ledger carrier,
 * a profile default, a selected check identity, a skill invocation, model text
 * and a mode toggle are all NOT positive engineering applicability.
 */
export function isEngineeringTaskApplicability(decision: TWLTaskApplicabilityDecision | undefined): boolean {
	return decision?.kind === "ENGINEERING"
}

/**
 * Whether the task's own scope PROHIBITS scheduling an engineering check.
 *
 * `ANSWER_ONLY` forbids machine work outright; `UNESTABLISHED` does not
 * positively authorize it either and is therefore prohibitive here — an
 * unspecified task is never presented as engineering-qualified. `READ_ONLY`
 * permits real reads (which may evidence repository facts) but still owes no
 * build/check.
 */
export function taskApplicationScopeProhibitsEngineeringCheck(decision: TWLTaskApplicabilityDecision | undefined): boolean {
	return !isEngineeringTaskApplicability(decision)
}

/**
 * THE CAPTURED OCCURRENCE OWNERSHIP OF ONE BOUND APPLICABILITY DECISION.
 *
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1, P0) — THE DEFECT THIS CLOSES.
 *
 * The live binding used to be identified by the DECISION VALUE it held, so a
 * fenced release compared `kind`/`source`/`detail`. Two DIFFERENT occurrences
 * can produce an EQUAL-VALUED decision (an activation restored from the same
 * committed durable record, or two activations under the same operator choice),
 * so a late cleanup of occurrence A matched occurrence B's live binding and
 * erased it. And the production disposal supplied NO owned argument at all, so
 * an OWNERLESS release cleared whatever was bound.
 *
 * Ownership is therefore a HOST-MINTED OPAQUE IDENTITY taken when the binding is
 * CREATED and carried by the caller that owns it. It is compared by identity
 * (never by decision value), so:
 *
 *   - the same-valued decision of a DIFFERENT occurrence has a different owner;
 *   - an ownerless, stale, foreign or repeated release releases NOTHING;
 *   - only the identity that OWNS the live binding can end it.
 *
 * It is a handle for the in-memory binding ONLY: it is never persisted, never
 * derived from a session id and never granted to a model turn.
 */
export type TWLTaskApplicabilityOwnership = string & { readonly __twlTaskApplicabilityOwnership: unique symbol }

/** The bound occurrence: the decision in force AND the identity that owns it. */
interface TWLTaskApplicabilityBinding {
	readonly decision: TWLTaskApplicabilityDecision
	readonly ownership: TWLTaskApplicabilityOwnership
}

/**
 * THE SESSION-KEYED BINDING OF ONE TASK'S APPLICABILITY DECISION.
 *
 * The decision is taken ONCE at the actual task start and then CONSERVED for the
 * rest of that task occurrence — a continuation, a restore or a re-attach of the
 * SAME session must not re-decide it (and a later environment value must not
 * re-decide it either). This is the incumbent session-keyed handoff discipline
 * (`bindSessionExecutionPolicy` / `peekSessionExecutionPolicy`), not a second
 * registry: one small in-memory record per live session id.
 *
 * A NEW task occurrence is FENCED: `clearTaskApplicability` drops the record when
 * the session reaches a terminal lifecycle event, so the next activation of that
 * id binds its own decision and can never inherit the earlier one's grant.
 */
const boundTaskApplicability = new Map<string, TWLTaskApplicabilityBinding>()

let taskApplicabilityOwnershipSequence = 0

/** Mint a fresh, opaque ownership identity for ONE bound occurrence. */
function mintTaskApplicabilityOwnership(): TWLTaskApplicabilityOwnership {
	taskApplicabilityOwnershipSequence += 1
	return `twl-task-applicability-occurrence:${taskApplicabilityOwnershipSequence}` as TWLTaskApplicabilityOwnership
}

/**
 * Bind the decision to a session id. Returns the decision in force.
 *
 * FIRST BINDING WINS: an established applicability decision is never replaced by
 * a later resolution, so a re-attach, a restore or a continuation conserves it.
 * The occurrence ownership is minted HERE, when the binding is created.
 */
export function bindTaskApplicability(sessionId: string, decision: TWLTaskApplicabilityDecision): TWLTaskApplicabilityDecision {
	const id = sessionId.trim()
	if (id.length === 0) return decision
	const existing = boundTaskApplicability.get(id)
	if (existing !== undefined) return existing.decision
	boundTaskApplicability.set(id, { decision, ownership: mintTaskApplicabilityOwnership() })
	return decision
}

/** The decision bound to a session, in any state. Peek, not take. */
export function peekTaskApplicability(sessionId: string | undefined): TWLTaskApplicabilityDecision | undefined {
	if (!sessionId) return undefined
	return boundTaskApplicability.get(sessionId.trim())?.decision
}

/**
 * The ownership identity of the binding currently in force for a session.
 *
 * This is the identity a caller CAPTURES at creation and presents at disposal.
 * It is never a substitute for a captured handle: a caller that only asks for
 * it at a LATE callback is asking "who owns the binding now", which is not the
 * same question as "which occurrence am I".
 */
export function peekTaskApplicabilityOwnership(sessionId: string | undefined): TWLTaskApplicabilityOwnership | undefined {
	if (!sessionId) return undefined
	return boundTaskApplicability.get(sessionId.trim())?.ownership
}

/**
 * Release a session's bound applicability decision.
 *
 * FENCES A NEW TASK OCCURRENCE: after release, the next activation of that id
 * resolves its own decision and can never inherit this one. It is per session id
 * and idempotent, and it never touches another session.
 */
export function clearTaskApplicability(sessionId: string): void {
	boundTaskApplicability.delete(sessionId.trim())
}
