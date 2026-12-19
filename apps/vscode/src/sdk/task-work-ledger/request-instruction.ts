/**
 * ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01 (W3) — the ACTIVE OBJECTIVE
 * instruction for the EXISTING `beforeModel` provider-request seam.
 *
 * WHY THIS EXISTS (causal finding, not a preference)
 * --------------------------------------------------
 * The frozen live session `1796060435416_9xpdx` charged 85 rounds: `root` 16,
 * `r1-image-pin` 68, R2-R10 0-1. The model kept engineering the whole task while
 * a scoped child owned the quantum.
 *
 * The final model-visible request could only ever carry ONE ledger string — the
 * scheduling notice — and that string is emitted only at an OWNERSHIP TRANSITION
 * (quantum expiry or host continuation).
 *
 * EVIDENCE DISCIPLINE (CORRECTION-01 W3). ZERO scheduling notices were found in
 * the session's 342 PERSISTED messages. That establishes that the notice never
 * became part of the persisted conversation; it does NOT establish that no notice
 * was ever delivered to the provider, because a request-local injection is not
 * necessarily persisted, and cache read/write behaviour was never measured. What
 * the frozen sources do support is narrower and sufficient: no steady-state,
 * always-present statement of the assigned scope existed on any request path.
 * Steady-state execution therefore had no model-visible statement of which item
 * owns the quantum, what its scope is, what condition authorizes its completion,
 * what the next action is, or what the model should do about it.
 *
 * `taskWorkLedgerSuffix()` rendered a bounded projection (root objective +
 * current item title + counts) but had ZERO production consumers, so it reached
 * no provider request at all.
 *
 * WHAT THIS ADDS, AND WHAT IT DOES NOT
 * ------------------------------------
 * It appends ONE bounded, ACTIONABLE instruction describing the objective the
 * ledger has already assigned. It is a projection of committed state:
 *
 *   - it schedules nothing, plans nothing, verifies nothing, decides nothing;
 *   - it does not narrow the durable ROOT objective (that stays complete in
 *     `parent.objective` and is retrievable via `inspect {complete:true}`);
 *   - it adds no tool, no lifecycle owner and no model invocation;
 *   - it carries exactly ONE revision identity (the engineering token);
 *   - it is an APPEND, so the cached system-prompt prefix stays byte-identical.
 *
 * When no scoped item owns the execution quantum it returns `null`, so the
 * ownerless boundary keeps being described by the existing scheduling notice
 * and an ordinary request is unchanged byte-for-byte.
 *
 * ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01 keeps that architecture and adds
 * CONTEXT-SENSITIVE engineering guidance derived from the SAME committed state:
 * an undecomposed root is told that a breakdown is the appropriate action when
 * the objective contains multiple independently actionable or verifiable
 * obligations (and that direct execution is appropriate for an atomic task),
 * and is told the schema-valid `propose_breakdown` intent; a scoped child keeps
 * its existing focus instruction and only learns that a further breakdown
 * remains permitted; a decomposed parent keeps the existing coordination
 * semantics. The host still decides NOTHING: no gate, no planner, no
 * scheduler, no extra model invocation.
 */

import { probeTwlEligibleWork, resolveWorkPlaneAdmissionPolicy } from "./before-tool-admission"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"

/**
 * Hard bound on the derived instruction (characters).
 *
 * ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01 CORRECTION-01 (W1): the bound is
 * retained, but it is now enforced by FIELD-AWARE BUDGETING, not by truncating
 * the finished string. The pre-correction renderer appended the mandatory tail
 * (the engineering intents and the mutation token) LAST and then sliced the whole
 * string at this bound, so a realistic root objective silently deleted the sole
 * mutation token, the `inspect {complete:true}` retrieval path and the
 * `report_blocker` intent. That removed authority information to meet a size
 * bound, which is exactly what a bounded derived view may never do.
 */
export const TWL_ACTIVE_OBJECTIVE_MAX_CHARS = 1200

/**
 * Per-field CAP on variable text. Nothing here is authority: it is the durable
 * objective (retrievable in full through `inspect {complete:true}`), the item
 * title, the authorized condition (whose complete text is likewise retrievable)
 * and the next action.
 */
const FIELD_CAP = {
	objective: 240,
	title: 200,
	condition: 300,
	nextAction: 240,
} as const

/**
 * Per-field FLOOR: how much variable text a field keeps when the budget is
 * under pressure. The condition keeps the largest floor because it is the
 * authority-bearing variable text; the title keeps the smallest because it is
 * restated by the item identity.
 */
const FIELD_FLOOR = {
	objective: 64,
	title: 48,
	condition: 120,
	nextAction: 64,
} as const

/**
 * ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01 (W2) — the DECOMPOSITION
 * OPPORTUNITY, stated for an UNDECOMPOSED ROOT and for nothing else.
 *
 * WHY (frozen live evidence, session `1796092790835_86ckd`, model
 * `qwen3.8-flash-next-q2_0`): the extension `4.1.26-c8a89f6cf` charged 32
 * root-attributed rounds with ZERO child items. The root owned the quantum the
 * whole time and the model-visible instruction told it, every round, to
 * "work this item now, and finish it before starting anything else" — a
 * LEAF-oriented instruction — while the tool schema offered `propose_breakdown`
 * and the mandatory instruction line never named it. Decomposition was
 * discoverable only from the tool schema, never from the repeated instruction.
 * The operator had to instruct decomposition explicitly; messages 71/73
 * (`propose_breakdown` at expectedRevision 39, then select `r2-carrier-timeouts`)
 * produced twelve children at revision 47.
 *
 * CLASSIFICATION: OPERATOR_ASSISTED_LIVE. This guidance is the hypothesis that
 * the missing statement is the defect; it is NOT a claim of deterministic
 * causality and NOT an autonomous qualification.
 *
 * WHAT IT IS NOT: a decomposition gate, an obligation to decompose, a planner, a
 * heuristic estimate of task size, or an extra model invocation. The MODEL
 * decides; the host only states the opportunity and the schema-valid intent.
 *
 * ACT-CLINEMM-TDP-00 (W1 experimental treatment): the wording is amended IN
 * PLACE to prefer independently verifiable OUTCOMES over horizontal phase
 * separation and to encourage timely LAWFUL settlement once an obligation is
 * qualified. This is a low-cost experimental guidance treatment — NOT a causal
 * claim about any incident and NOT a claim that wording improves work quality;
 * live efficacy remains PENDING_OPERATOR. No flag, channel, authority or budget
 * change is added: the clause is SHORTER than the incumbent and keeps the
 * breakdown-before-broad-execution, preservation and direct-atomic-execution
 * semantics.
 */
const DECOMPOSITION_OPPORTUNITY =
	"If multiple independently actionable or verifiable obligations exist, propose a breakdown before broad " +
	"execution. Prefer verifiable outcomes over phases; settle each when qualified. Preserve objective, constraints " +
	"and evidence. Execute atomic tasks directly."

/**
 * The schema-valid intent, and the evidence-location rule that applies to the
 * children a breakdown would create.
 *
 * Argument names are the tool's real ones (`TWL_OPERATION_ARGUMENTS`:
 * `propose_breakdown` requires `items`, plus `expectedRevision` like every
 * other mutation); `parentItemId` is the one defaulted argument and defaults to
 * the root item. The evidence sentence is the EXISTING authority, restated: a
 * machine-verifiable condition may only cite locations the host has authorized,
 * and `inspect` is how those locations are discovered. No new authority is
 * introduced by it.
 */
const DECOMPOSITION_INTENT =
	"Breakdown intent: propose_breakdown {operation, parentItemId, items, expectedRevision}; machine-verifiable " +
	"artifact conditions must cite authorized evidence locations, which inspect lists."

/**
 * The SCOPED-CHILD clause (W2): a selected child keeps FOCUSED execution — the
 * existing focus sentence is unchanged and still leads — while further
 * decomposition stays permitted when the child genuinely turns out to contain
 * independent obligations. It is appended to the focus sentence so the child
 * path keeps exactly one focus statement.
 *
 * ACT-CLINEMM-TDP-00 (W1 experimental treatment): amended IN PLACE to permit
 * genuine further decomposition while preferring outcomes over phases. Same
 * byte length as the incumbent, same focused scope and no sibling invitation.
 */
const SCOPED_CHILD_DECOMPOSITION =
	" Further breakdown permitted for genuine independent obligations; prefer outcomes over phases."

/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W4) — the DECOMPOSED
 * PARENT statement.
 *
 * A decomposed parent is a CONTAINER, and the generic leaf-oriented focus
 * sentence is FALSE for it: it cannot be "finished" by execution, because its
 * own completion condition — not its children's — is what governs it, and the
 * kernel admits `request_verification` on it only once every child is
 * dispositioned (`mayRequestVerification` / `childrenResolved` in the Elm
 * kernel, Domain.elm:1015-1026 and Transition.elm:1358-1368).
 *
 * So a decomposed parent told only "work this item now, and finish it before
 * starting anything else" is told to do something it cannot do, and is never
 * told the one route that CAN discharge it. The only remaining visible move is
 * to create a NEW obligation that the model can finish — which is exactly the
 * replacement-obligation proliferation observed in the 2026-12-08 incident
 * (five `-v2` obligations verified while the originals stayed outstanding).
 *
 * This statement is therefore MANDATORY for the `decomposed-parent` standing
 * and states only TRUE facts about COMMITTED state:
 *
 *   - the item is a decomposed container that is still OUTSTANDING;
 *   - its own completion condition still governs it (the children never
 *     satisfy it — `dependenciesSatisfied` requires a terminal disposition);
 *   - once its children are settled, `request_verification` on THIS item is
 *     its lawful settlement;
 *   - creating a replacement obligation does NOT discharge it.
 *
 * It grants no authority, relaxes no refusal, and changes no kernel
 * semantics: every statement is a restatement of what the kernel already
 * enforces.
 */
const DECOMPOSED_PARENT_SETTLEMENT =
	"Decomposed parent: this item is a decomposed container that is still OUTSTANDING — its own completion condition " +
	"still governs it, and its children do not satisfy it. Once its children are settled, settle THIS item with " +
	"request_verification against its own condition; creating a replacement obligation does NOT discharge it."

/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02 — the
 * SEMANTIC decomposed parent.
 *
 * `request_verification` alone does NOT settle a SEMANTIC parent. The
 * incumbent kernel says so, and it was established EXECUTABLY against the real
 * transition kernel (not by reading it):
 *
 *   - `attestCompletion` (Transition.elm) is the ONLY path to `Attested`, and
 *     it requires `item.state == AwaitingVerification` (guard 3) plus
 *     `assuranceRequirement == AllowSemanticAttestation` (guard 2) plus the
 *     effective policy authorizing attestation (guard 1). Those are KERNEL
 *     guards on the transition, not a model-facing call sequence: the
 *     model-facing `attest_completion` operation COMPOSES the existing
 *     `request_verification` + host settlement + attestation transitions
 *     inside ONE call when the item is open with no request outstanding
 *     (`ledger-tool.ts`, the ENGINEERING-INTENT-PROTOCOL composition).
 *   - `request_verification` on the parent IS admitted once its children are
 *     dispositioned (`mayRequestVerification` → `childrenResolved`), and it
 *     moves the parent to `AwaitingVerification` — which is exactly the state
 *     the attestation guard requires. That transition is what the host
 *     composes; the model does not have to issue it separately.
 *
 * So the authorized settlement route for a SEMANTIC decomposed parent is ONE
 * model-facing operation: `attest_completion` with an evidence-backed account.
 * The host composes the `request_verification` it needs (and the host answers
 * that request with the semantic residue) before the attestation is proposed,
 * so demanding a separate model-facing request would add a round trip that
 * protects no invariant. `request_verification` ALONE still leaves the parent
 * outstanding, because a host observation can establish a machine-verifiable
 * condition but NOT a semantic one — that statement is preserved.
 *
 * The generic statement above therefore names only `request_verification`,
 * which for a semantic parent directs it EXCLUSIVELY toward an operation that
 * cannot settle it. That is the exact failure mode this ACT class is about: an
 * obligation with no visible terminal route. This variant names the whole
 * lawful route instead.
 *
 * NO NEW POLICY, ABSTRACTION, PROTOCOL OR ENVIRONMENT VARIABLE: the branch is
 * taken from the EXISTING `item.assuranceRequirement` classification (the same
 * field `conditionLine` already reads), and the operations it names are the
 * EXISTING `request_verification` and `attest_completion` intents already
 * advertised in `INTENTS_LINE`.
 */
const DECOMPOSED_PARENT_SEMANTIC_SETTLEMENT =
	"Decomposed parent: this item is a decomposed container that is still OUTSTANDING — its own completion condition " +
	"still governs it, and its children do not satisfy it. Its condition is SEMANTIC: once its children are settled, " +
	"settle THIS item with attest_completion (the host composes the request it needs; no separate call is required); " +
	"request_verification alone does NOT settle it. A replacement obligation does NOT discharge it."

/** How many sibling item identities are named as out of scope. */
const SIBLING_LIMIT = 4

const SEP = "\n"

/** Item states that are already dispositioned and are not out-of-scope work. */
const DISPOSITIONED_STATES = new Set(["verified", "attested", "withdrawn"])

export interface TWLActiveObjectiveInput {
	/** The committed durable snapshot (authoritative). */
	readonly snapshot: TWLSnapshotJson
	/** The ONE revision identity a model proposal may send. */
	readonly engineeringRevision: number
}

function oneLine(value: string): string {
	return value.replace(/\s+/g, " ").trim()
}

/** A variable-text field after fitting: the text actually rendered, and whether it lost bytes. */
interface Fitted {
	readonly text: string
	readonly truncated: boolean
}

function fit(value: string, limit: number): Fitted {
	const flat = oneLine(value)
	if (flat.length === 0) return { text: "", truncated: false }
	if (limit <= 0) return { text: "", truncated: true }
	if (flat.length <= limit) return { text: flat, truncated: false }
	return { text: `${flat.slice(0, Math.max(0, limit - 3))}...`, truncated: true }
}

/**
 * The item's AUTHORIZED completion condition, stated truthfully.
 *
 * A null condition is not "done whenever the model says so": the assurance class
 * decides how completion can be established, so it is named instead of being
 * silently omitted.
 *
 * When the condition is ABBREVIATED, that fact is stated explicitly and the
 * deliberate retrieval of the complete condition is preserved in the same line,
 * so a bounded view never implies that the excerpt is the whole authority.
 */
function conditionLine(item: TWLWorkItemJson, fitted: Fitted, hasCondition: boolean): string {
	if (!hasCondition) {
		return (
			"Done when: no machine-checkable condition was authorized for this item; " +
			`completion requires an evidence-backed attestation (${item.assuranceRequirement}).`
		)
	}
	if (!fitted.truncated) return `Done when: ${fitted.text}`
	return `Done when: ${fitted.text} [abbreviated; complete condition: inspect complete:true]`
}

function nextActionLine(fitted: Fitted, dropped: boolean): string {
	if (dropped || fitted.text.length === 0) {
		return "Next action: none recorded; inspect the item and establish the next concrete step."
	}
	return `Next action: ${fitted.text}`
}

function focusLine(named: readonly string[], outOfScopeCount: number, allowFurtherDecomposition: boolean): string {
	const suffix = allowFurtherDecomposition ? SCOPED_CHILD_DECOMPOSITION : ""
	if (outOfScopeCount === 0) {
		return `Focus: work this item now, and finish it before starting anything else.${suffix}`
	}
	const plural = outOfScopeCount === 1 ? "is" : "are"
	if (named.length === 0) {
		return (
			`Focus: work this item now. ${outOfScopeCount} other ${outOfScopeCount === 1 ? "item" : "items"} ${plural} ` +
			`NOT your current assignment; do not work ${outOfScopeCount === 1 ? "it" : "them"} until this item is ` +
			`checkpointed, attested or blocked.${suffix}`
		)
	}
	const extra = outOfScopeCount > named.length ? ` (+${outOfScopeCount - named.length} more)` : ""
	return (
		`Focus: work this item now. ${named.join(", ")}${extra} ` +
		`${named.length === 1 ? "is a different item and is" : "are different items and are"} ` +
		`NOT your current assignment; do not work ${named.length === 1 ? "it" : "them"} until this item is ` +
		`checkpointed, attested or blocked.${suffix}`
	)
}

/**
 * The sibling-scope restriction for a DECOMPOSED PARENT, stated WITHOUT the
 * leaf-oriented completion imperative.
 *
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C2).
 *
 * The generic `focusLine` cannot be reused here: every one of its forms ends
 * with an imperative about FINISHING the active item — "finish it before
 * starting anything else", or "until this item is checkpointed, attested or
 * blocked". A decomposed parent is a CONTAINER: it is settled by
 * `request_verification` against its OWN condition, and for a machine-checkable
 * condition it can be NEITHER checkpointed NOR attested NOR blocked into a
 * settlement. So the imperative is not merely unhelpful for this shape, it is
 * FALSE.
 *
 * What IS true, and is preserved here, is the SCOPE restriction: the siblings
 * are not the model's assignment, and the model must not start them while this
 * container is still open. That restriction is stated in the parent's own terms
 * — they are not settled until THIS item is settled.
 *
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02: the
 * settlement operation named here is ASSURANCE-AWARE. For a HOST-VERIFIED
 * parent the lawful settlement is `request_verification` alone (a host
 * observation then disposes of it). For a SEMANTIC parent, `request_verification`
 * alone does NOT settle it — the terminal disposition is `Attested`, reached by
 * `attest_completion` after the request — so naming `request_verification`
 * alone here would again point the semantic parent exclusively at an operation
 * that cannot settle it. The scope restriction itself is unchanged in both
 * cases: the siblings stay out of scope until THIS item is settled.
 */
function decomposedParentScopeLine(named: readonly string[], outOfScopeCount: number, semantic: boolean): string {
	const settlement = semantic ? "attest_completion" : "request_verification"
	if (outOfScopeCount === 0) {
		return `Scope: this decomposed parent is your only assignment; settle it with ${settlement} as stated above.`
	}
	const plural = outOfScopeCount === 1 ? "is" : "are"
	if (named.length === 0) {
		return (
			`Scope: ${outOfScopeCount} other ${outOfScopeCount === 1 ? "item" : "items"} ${plural} NOT your current assignment; ` +
			`do not work ${outOfScopeCount === 1 ? "it" : "them"} until this decomposed parent is settled by ${settlement}.`
		)
	}
	const extra = outOfScopeCount > named.length ? ` (+${outOfScopeCount - named.length} more)` : ""
	return (
		`Scope: ${named.join(", ")}${extra} ` +
		`${named.length === 1 ? "is a different item and is" : "are different items and are"} NOT your current assignment; ` +
		`do not work ${named.length === 1 ? "it" : "them"} until this decomposed parent is settled by ${settlement}.`
	)
}

/**
 * How the active item stands with respect to decomposition.
 *
 * ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01 (W2). The classification is read
 * from COMMITTED state only — the item's parent identity and its open children —
 * so it is a projection of what the ledger already recorded, never an estimate
 * of task size and never a decision:
 *
 *   - `undecomposed-root`: the durable root, with no open children. This is the
 *     shape that charged 32 root rounds with zero children in the frozen
 *     session, and it is the ONLY shape that receives the decomposition
 *     opportunity (a root whose children are all dispositioned is back in this
 *     shape, because the remaining obligations are then unrepresented);
 *   - `scoped-child`: a selected child with no open children of its own. It keeps
 *     the existing focus instruction and only learns that a further breakdown
 *     remains permitted;
 *   - `decomposed-parent`: an item that already owns open children, so the
 *     existing coordination and completion semantics are preserved unchanged.
 *
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C2): a
 * parent WHOSE CHILDREN ARE ALL DISPOSITIONED is STILL a decomposed parent, and
 * it is the exact state in which its own settlement becomes lawful. The
 * incumbent classification read only OPEN children, so a parent whose children
 * had all settled REGRESSED to `undecomposed-root`/`scoped-child` and LOST the
 * settlement statement — the guidance vanished at precisely the moment it became
 * actionable, and the model was handed the leaf-oriented focus sentence
 * instead. The classification now reads the parent's OWN committed state: an
 * item that has children at all is a container, and a container is settled, not
 * executed.
 */
type TWLDecompositionStanding = "undecomposed-root" | "scoped-child" | "decomposed-parent"

function decompositionStanding(snapshot: TWLSnapshotJson, item: TWLWorkItemJson): TWLDecompositionStanding {
	const children = snapshot.items.filter((candidate) => candidate.parentItemId === item.itemId)
	if (children.length > 0) return "decomposed-parent"
	return item.parentItemId === null ? "undecomposed-root" : "scoped-child"
}

/**
 * The five engineering intents and the ONE retrieval path.
 *
 * Every argument name here is checked against the tool's real per-operation
 * requirement set (`TWL_OPERATION_ARGUMENTS` in `ledger-tool.ts`): select needs
 * `itemId`, checkpoint needs `itemId`+`checkpointId`+`summary`, report_blocker
 * needs `itemId`+`blockers`, attest_completion needs `itemId`+`account`+
 * `evidenceRefs`, request_verification needs `itemId`, and every operation
 * except `inspect` needs `expectedRevision`. `itemId` is stated once as the
 * active item so the line stays bounded. `request_verification` is the ONLY way
 * a host-verified condition can be discharged, so it is advertised too.
 *
 * This block is MANDATORY: it is never abbreviated, never moved behind a
 * truncation point, and never dropped to satisfy a size bound.
 */
const INTENTS_LINE =
	"Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends " +
	"expectedRevision = the token below): " +
	"checkpoint {operation, checkpointId, summary}; " +
	"request_verification {operation}; " +
	"attest_completion {operation, account, evidenceRefs}; " +
	"report_blocker {operation, blockers}; " +
	"select {operation, itemId:<other>}; " +
	"inspect {operation, complete:true} -> untruncated goal and condition."

/**
 * Render the bounded instruction, or `null` when nothing scoped is assigned.
 *
 * BUDGET DISCIPLINE (CORRECTION-01 W1). The instruction is composed from MANDATORY
 * lines (active item identity, the focus sentence, the five intents + retrieval
 * path, the sole mutation token) and VARIABLE lines (title, root objective
 * excerpt, authorized condition excerpt, next action, sibling identities). Only
 * the variable lines are ever shortened, and they are shortened FIELD BY FIELD in
 * a fixed priority order:
 *
 *   1. sibling identities stop being named (the count is still stated);
 *   2. the item title is dropped (the identity line still names the item);
 *   3. the next action shrinks to its floor;
 *   4. the root-objective excerpt shrinks to its floor;
 *   5. the authorized condition shrinks to its floor, WITH an explicit
 *      "abbreviated" note and the retrieval path in the same line;
 *   6. the root-objective excerpt is dropped last of all (it stays complete in the
 *      ledger and is retrievable through `inspect {complete:true}`);
 *   7. the next-action line degrades to the truthful "none recorded" sentence.
 *
 * The condition excerpt is never dropped. If the mandatory core alone cannot fit,
 * the mandatory core is rendered intact and the variable text is omitted
 * entirely: authority information is never removed to meet a size bound.
 *
 * DECOMPOSITION (ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01). The decomposition
 * opportunity and its schema-valid intent are MANDATORY for an undecomposed
 * root, so they are part of the core and are never shortened or dropped. The
 * cost is paid by VARIABLE text: at the bound, a long root objective excerpt is
 * dropped and remains recoverable through `inspect {complete:true}`, whose
 * retrieval path stays advertised in the mandatory intents line. For an
 * undecomposed root with no recorded next action the generic "establish the next
 * concrete step" sentence is omitted, because the decomposition decision IS the
 * next step for that shape.
 *
 * Never throws: this runs inside `beforeModel`, where a thrown hook would break
 * an ordinary model request.
 */
/**
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01) — THE INITIAL
 * ALLOCATION AFFORDANCE.
 *
 * WHY THIS EXISTS (a reproduced causal finding, not a preference)
 * -----------------------------------------------------------
 * Four live ACA-01 qualification workloads (L1/L2/L3/L3-N) reproduced the
 * SAME trajectory: the model attempted an ordinary work-plane operation
 * before any task work item owned the execution quantum, the host refused it
 * (`twl_work_plane_admission_denied: no item owns the execution quantum`),
 * and the model then inspected the ledger, selected the root and retried the
 * original operation successfully. The avoidable cost is the refusal and the
 * recovery work it forces.
 *
 * The SOURCE-BOUND cause is established at the REAL first-request seam:
 *
 *   - the ledger's ONLY model-facing instruction carrier
 *     (`renderActiveObjectiveInstruction`) returns `null` while no item owns
 *     the execution quantum, so in the very state that precedes the first
 *     work-plane attempt the ledger emits ZERO bytes;
 *   - in the ALLOCATED state the carrier does speak, but it advertises
 *     `select` ONLY as a way to hand ownership to a DIFFERENT item
 *     (`itemId:<other>`), and it never states that ordinary work-plane tools
 *     are refused without an allocation, nor that a selection request is not
 *     a committed allocation;
 *   - the ONLY place the prerequisite is stated today is the REFUSAL that
 *     follows the inadmissible attempt — i.e. AFTER the failure.
 *
 * So the prerequisite was ABSENT, not merely ambiguous or late.
 *
 * WHAT THIS IS
 * ------------
 * ONE bounded, MODEL-FACING statement of the allocation prerequisite, carried
 * by the INCUMBENT instruction renderer through the INCUMBENT `beforeModel`
 * append seam. It is GUIDANCE, never authority:
 *
 *   - it grants no allocation, commits no selection, opens no gate;
 *   - it changes no admission decision, no ownership boundary and no quantum
 *     accounting;
 *   - it names the EXISTING `task_work_ledger` selection operation and the
 *     EXISTING argument names (`operation`, `itemId`, `expectedRevision`);
 *   - it is conditioned on the EFFECTIVE admission policy, so it never
 *     advertises a mandatory behaviour for a configuration in which the
 *     requirement is disabled (IWA-01 I6);
 *   - it states only facts about COMMITTED state, so it never claims that an
 *     allocation is absent, available or committed falsely (IWA-01 I7);
 *   - it NEVER names a specific item as the one to select, so it cannot
 *     manufacture an implicit root preference (IWA-01 I2). The eligible item
 *     is the model's to discover through the incumbent `inspect` operation.
 */
const ALLOCATION_PREREQUISITE =
	"Allocation prerequisite: no item owns the execution quantum yet, so ordinary work-plane tools " +
	"(reading, searching, editing, running commands) are refused until an allocation is established. " +
	"Use the existing task_work_ledger selection operation to select an eligible item: " +
	"select {operation, itemId} plus expectedRevision. A selection request is not a committed allocation — " +
	"the allocation exists only once the selection is accepted. Inspect first to identify the eligible items, " +
	"then select one and continue the requested work."

/**
 * The schema-valid selection intent, stated with the tool's REAL argument
 * names.
 *
 * `itemId` and `expectedRevision` are checked against the tool's own
 * per-operation requirement set (`TWL_OPERATION_ARGUMENTS` in `ledger-tool.ts`:
 * `select` requires `itemId`, plus `expectedRevision` like every other
 * mutation). No argument name is invented here.
 */
const ALLOCATION_SELECTION_INTENT =
	"Selection intent: inspect {operation} to list the eligible items, then select {operation, itemId} " +
	"(expectedRevision = the token below)."

/**
 * The BOUNDED token line the ownerless affordance carries.
 *
 * The mutation token is the ONE revision identity a proposal may send, and it
 * is the incumbent's own `engineeringRevision`. The ownerless affordance
 * carries it so the model can form a valid selection proposal immediately —
 * WITHOUT an extra inspection round-trip.
 */
function allocationTokenLine(engineeringRevision: number): string {
	return `Mutation token: expectedRevision = ${engineeringRevision} (the only revision to send).`
}

export function renderActiveObjectiveInstruction(input: TWLActiveObjectiveInput): string | null {
	try {
		const { snapshot, engineeringRevision } = input
		if (snapshot.status.kind === "terminal") return null
		if (snapshot.suspended) return null
		if (snapshot.activeItemId === null) {
			// ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01): the
			// OWNERLESS affordance. This is the state in which the model
			// chooses whether to attempt an allocation-gated work-plane
			// operation, and it is the state in which the incumbent emitted
			// NOTHING. The prerequisite must be discoverable HERE, before the
			// refusal.
			//
			// It is conditioned on the EFFECTIVE admission policy: with the
			// enforcement disabled there is no prerequisite to state, and
			// claiming one would be a false requirement (IWA-01 I6).
			if (!resolveWorkPlaneAdmissionPolicy().enabled) return null
			//
			// It is ALSO conditioned on ELIGIBLE WORK EXISTING. The affordance
			// names a legitimate route — "select an eligible item" — so it must
			// not be emitted when no item may lawfully take the quantum: in
			// that state the truthful guidance belongs to the incumbent
			// scheduling notice and the completion/blocker paths, and an
			// instruction to select would name a transition that cannot be
			// made (IWA-01 I7, and the HOTS-01 failure class this probe
			// already exists to prevent).
			//
			// The probe is the INCUMBENT one (`probeTwlEligibleWork`), read from
			// the same COMMITTED state the admission authority reads. It is a
			// read, never a decision: the kernel still decides every
			// transition.
			const eligibleWork = probeTwlEligibleWork(snapshot)
			if (eligibleWork !== "eligible_work_exists" && eligibleWork !== "unknown") return null
			return [
				"[TWL ALLOCATION PREREQUISITE]",
				ALLOCATION_PREREQUISITE,
				ALLOCATION_SELECTION_INTENT,
				allocationTokenLine(engineeringRevision),
			].join(SEP)
		}
		const item = snapshot.items.find((candidate) => candidate.itemId === snapshot.activeItemId)
		if (!item) return null
		if (DISPOSITIONED_STATES.has(item.state)) return null

		const outOfScope = snapshot.items.filter(
			(candidate) =>
				candidate.itemId !== item.itemId &&
				candidate.parentItemId === item.parentItemId &&
				!DISPOSITIONED_STATES.has(candidate.state),
		)

		const hasCondition = item.verificationCondition !== null && oneLine(item.verificationCondition).length > 0
		const rawCondition = hasCondition ? (item.verificationCondition as string) : ""
		const rawNext = item.nextAction ?? item.checkpoint?.nextAction ?? null
		const rawNextText =
			rawNext !== null && oneLine(rawNext).length > 0
				? rawNext
				: item.checkpoint === null
					? ""
					: `continue from checkpoint "${item.checkpoint.checkpointId}" (${oneLine(item.checkpoint.summary)})`
		const rawObjective = snapshot.parent === null ? "" : snapshot.parent.objective

		const standing = decompositionStanding(snapshot, item)

		const plan = {
			title: fit(item.title, FIELD_CAP.title),
			objective: fit(rawObjective, FIELD_CAP.objective),
			condition: fit(rawCondition, FIELD_CAP.condition),
			next: fit(rawNextText, FIELD_CAP.nextAction),
			namedSiblings: outOfScope.slice(0, SIBLING_LIMIT).map((candidate) => candidate.itemId),
			dropObjective: false,
			dropTitle: false,
			dropNext: false,
		}

		const compose = (): string => {
			const lines: string[] = ["[TWL ACTIVE OBJECTIVE]"]
			const titleSuffix = plan.dropTitle || plan.title.text.length === 0 ? "" : ` - ${plan.title.text}`
			lines.push(`Active item: ${item.itemId}${titleSuffix}`)
			if (!plan.dropObjective && plan.objective.text.length > 0) {
				lines.push(`Task goal (complete text: inspect complete:true): ${plan.objective.text}`)
			}
			lines.push(conditionLine(item, plan.condition, hasCondition))
			// ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01 (W2). An undecomposed root
			// with nothing recorded gets the decomposition decision INSTEAD of the
			// generic "establish the next concrete step" sentence: for that shape
			// the truthful next step IS the breakdown-or-direct-execution decision,
			// and the two statements would contradict each other by repetition.
			//
			// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02. The
			// SAME principle applies to a DECOMPOSED PARENT: its truthful next step
			// IS the settlement of the container, which the settlement statement
			// already names in full. A recorded next action is still shown when
			// there is one, but when there is none the generic "establish the next
			// concrete step" sentence is omitted — it would name a step the model
			// cannot take (the container is settled, not worked) and it consumed
			// budget that the mandatory settlement statement needs.
			const rootWithoutNextAction = standing === "undecomposed-root" && (plan.dropNext || plan.next.text.length === 0)
			const parentWithoutNextAction = standing === "decomposed-parent" && (plan.dropNext || plan.next.text.length === 0)
			if (!rootWithoutNextAction && !parentWithoutNextAction) {
				lines.push(nextActionLine(plan.next, plan.dropNext))
			}
			if (standing === "undecomposed-root") {
				// The DECOMPOSITION OPPORTUNITY replaces the leaf-oriented focus
				// instruction, which is the exact statement that told a compound
				// root to "finish it before starting anything else" for 32 rounds.
				lines.push(`Decomposition: ${DECOMPOSITION_OPPORTUNITY}`)
				lines.push(DECOMPOSITION_INTENT)
			} else if (standing === "decomposed-parent") {
				// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W4). A
				// decomposed parent CANNOT be finished by execution, so the
				// leaf-oriented focus sentence is false for it. It is replaced by
				// the statement of what the shape actually requires: the parent is
				// still outstanding, its own condition governs it, and
				// `request_verification` on THIS item is its lawful settlement
				// once its children are dispositioned.
				//
				// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01
				// (C2). The generic `focusLine` is NOT emitted for this shape. It
				// ends in "work this item now, and finish it before starting
				// anything else" (or "do not work <siblings> until this item is
				// checkpointed, attested or blocked") — BOTH are leaf-oriented
				// imperatives about an item that can only be SETTLED by
				// `request_verification` against its own condition, and the
				// "checkpointed, attested or blocked" form is additionally a
				// FALSE account of a host-verification obligation: a decomposed
				// parent whose condition is machine-checkable cannot be
				// checkpointed into completion, nor attested, nor blocked into a
				// settlement. Emitting it next to the settlement statement told
				// the model two incompatible things at once, and the leaf-shaped
				// one is the one the incident's model acted on.
				//
				// The LEGITIMATE sibling-scope restriction is preserved — the
				// siblings are still out of scope, and the parent is still the
				// active assignment — but it is stated WITHOUT the leaf-oriented
				// completion imperative.
				//
				// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02.
				// The settlement route is ASSURANCE-AWARE, from the EXISTING
				// `item.assuranceRequirement` classification. A HOST-VERIFIED
				// parent is settled by `request_verification` alone. A SEMANTIC
				// parent is NOT: `attest_completion` is the only path to
				// `Attested`, it requires the item to be `AwaitingVerification`,
				// and a host observation cannot establish a semantic condition —
				// so the semantic parent's route is `request_verification` and
				// THEN `attest_completion`. Stating `request_verification` alone
				// for a semantic parent would point it exclusively at an
				// operation that cannot settle it.
				const semanticParent = item.assuranceRequirement === "semantic_attestation"
				lines.push(semanticParent ? DECOMPOSED_PARENT_SEMANTIC_SETTLEMENT : DECOMPOSED_PARENT_SETTLEMENT)
				lines.push(decomposedParentScopeLine(plan.namedSiblings, outOfScope.length, semanticParent))
			} else {
				lines.push(focusLine(plan.namedSiblings, outOfScope.length, standing === "scoped-child"))
			}
			lines.push(INTENTS_LINE)
			lines.push(`Mutation token: expectedRevision = ${engineeringRevision} (the only revision to send).`)
			return lines.join(SEP)
		}

		let rendered = compose()
		// Ordered, idempotent degradation of VARIABLE text only. Each step removes
		// bytes monotonically and applies at most once, so the loop terminates; the
		// guard is a defensive bound, not the mechanism.
		const reductions: Array<() => boolean> = [
			() => {
				if (plan.namedSiblings.length === 0) return false
				plan.namedSiblings = []
				return true
			},
			() => {
				if (plan.dropTitle || plan.title.text.length === 0) return false
				plan.dropTitle = true
				return true
			},
			() => {
				if (plan.next.text.length <= FIELD_FLOOR.nextAction) return false
				plan.next = fit(rawNextText, FIELD_FLOOR.nextAction)
				return true
			},
			() => {
				if (plan.objective.text.length <= FIELD_FLOOR.objective) return false
				plan.objective = fit(rawObjective, FIELD_FLOOR.objective)
				return true
			},
			() => {
				if (!hasCondition || plan.condition.text.length <= FIELD_FLOOR.condition) return false
				plan.condition = fit(rawCondition, FIELD_FLOOR.condition)
				return true
			},
			() => {
				if (plan.dropObjective || plan.objective.text.length === 0) return false
				plan.dropObjective = true
				return true
			},
			() => {
				if (plan.dropNext || plan.next.text.length === 0) return false
				plan.dropNext = true
				return true
			},
		]
		for (let guard = 0; rendered.length > TWL_ACTIVE_OBJECTIVE_MAX_CHARS && guard <= reductions.length; guard += 1) {
			let reduced = false
			for (const reduction of reductions) {
				if (!reduction()) continue
				rendered = compose()
				reduced = true
				break
			}
			if (!reduced) break
		}
		return rendered
	} catch {
		return null
	}
}

// ---------------------------------------------------------------------------
// Request injection (the existing `beforeModel` append seam)
// ---------------------------------------------------------------------------

export type TWLInjectedInstructionKind = "scheduling" | "active-objective"

export interface TWLInjectedInstruction {
	readonly kind: TWLInjectedInstructionKind
	readonly text: string
}

export interface TWLInjectedMessage {
	readonly id: string
	readonly role: "user"
	readonly content: Array<{ readonly type: "text"; readonly text: string }>
	readonly createdAt: number
	readonly metadata: Record<string, unknown>
}

/**
 * Build the injected `user`-role messages for ONE provider request.
 *
 * Same shape the runtime's own reminders use: `userRunSpan: 0` marks the message
 * as injected context rather than user input. Empty instructions produce no
 * message at all, so a request with nothing to say is left untouched.
 */
export function buildTWLInjectedMessages(
	sessionId: string,
	instructions: readonly TWLInjectedInstruction[],
	now: number,
): TWLInjectedMessage[] {
	const messages: TWLInjectedMessage[] = []
	for (const instruction of instructions) {
		const text = instruction.text.trim()
		if (text.length === 0) continue
		messages.push({
			id:
				instruction.kind === "scheduling"
					? `twl-scheduling-${sessionId}-${now}`
					: `twl-active-objective-${sessionId}-${now}`,
			role: "user",
			content: [{ type: "text", text: instruction.text }],
			createdAt: now,
			metadata:
				instruction.kind === "scheduling"
					? { userRunSpan: 0, taskWorkLedgerScheduling: true }
					: { userRunSpan: 0, taskWorkLedgerActiveObjective: true },
		})
	}
	return messages
}
