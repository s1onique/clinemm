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
 */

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

function focusLine(named: readonly string[], outOfScopeCount: number): string {
	if (outOfScopeCount === 0) return "Focus: work this item now, and finish it before starting anything else."
	const plural = outOfScopeCount === 1 ? "is" : "are"
	if (named.length === 0) {
		return (
			`Focus: work this item now. ${outOfScopeCount} other ${outOfScopeCount === 1 ? "item" : "items"} ${plural} ` +
			`NOT your current assignment; do not work ${outOfScopeCount === 1 ? "it" : "them"} until this item is ` +
			"checkpointed, attested or blocked."
		)
	}
	const extra = outOfScopeCount > named.length ? ` (+${outOfScopeCount - named.length} more)` : ""
	return (
		`Focus: work this item now. ${named.join(", ")}${extra} ` +
		`${named.length === 1 ? "is a different item and is" : "are different items and are"} ` +
		`NOT your current assignment; do not work ${named.length === 1 ? "it" : "them"} until this item is ` +
		"checkpointed, attested or blocked."
	)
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
 * Never throws: this runs inside `beforeModel`, where a thrown hook would break
 * an ordinary model request.
 */
export function renderActiveObjectiveInstruction(input: TWLActiveObjectiveInput): string | null {
	try {
		const { snapshot, engineeringRevision } = input
		if (snapshot.status.kind === "terminal") return null
		if (snapshot.suspended) return null
		if (snapshot.activeItemId === null) return null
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
			lines.push(nextActionLine(plan.next, plan.dropNext))
			lines.push(focusLine(plan.namedSiblings, outOfScope.length))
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
