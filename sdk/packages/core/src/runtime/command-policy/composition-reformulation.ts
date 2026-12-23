/**
 * Composition Reformulation Delivery — bounded, structured, deterministic.
 *
 * ACT-CLINEMM-AA-05-15-FACTORY-INSPECTION-UX-REPAIR-01
 *
 * WHAT THIS IS
 * ------------
 * The SECOND bounded reformulation family. It extends the incumbent
 * COMMAND-SAFETY-REFORMULATION01 delivery seam (one-shot, no approval card,
 * `{ approved: false, reason }`) to the avoidable opaque-composition class:
 * a composed shell request that the conservative mode-ALL gate refuses with
 * `ask / host_mode_all_opaque_authority_indeterminate` even though the facts
 * it asks for are obtainable through the already-authorized bounded read
 * surface. In that class the approval card is friction, not consent.
 *
 * WHAT IT CANNOT DO
 * -----------------
 * It NEVER authorizes anything. It returns model-facing prose only; the raw
 * shell string is still never executed without the ordinary path, and the
 * reformulated work is governed by the SAME incumbent consent gates
 * (`readFiles` for the read class, the canonical lattice for commands).
 * It reads NO raw command text: the eligibility inputs are the decision
 * kind/source, the evaluated host authorization mode and the STRUCTURED
 * refusal classification the authoritative evaluator already computed.
 * It confers no resource access, no execution authority, no disclosure
 * authority and it changes no protection boundary.
 *
 * BOUNDARY (load-bearing conservation)
 * ------------------------------------
 * Reformulation is withheld for every refusal class that indicates a genuinely
 * new access or an unresolvable authority question:
 *   - `path-authority-unbound`      → the requested resource authority is not
 *                                     established; the approval card IS the
 *                                     required consent. Keep it.
 *   - `indeterminate-unknown`       → the cause could not be determined.
 *                                     Fail closed. Keep the card.
 *   - absent classification         → CAPTURE_INSUFFICIENT discipline: no
 *                                     reformulation (safe-by-default).
 * Only the two AVOIDABLE composition classes are eligible.
 */

import type { CommandDecision, CommandHostAuthorization } from "./command-policy-types";

/**
 * Stable internal reason code. Mirrored verbatim by the V2 capture codePoint
 * `commandSafety.reformulation.v1` so capture and decision stay in lockstep.
 */
export const COMPOSITION_REFORMULATION_REASON_CODE = "AVOIDABLE_OPAQUE_COMPOSITION";

/**
 * Refusal classes that describe an AVOIDABLE composition-form refusal: the
 * requested facts are reachable through the already-authorized bounded read
 * surface, and no new resource access is being requested by the composition
 * form itself. Frozen set — additions require their own authorization.
 */
const AVOIDABLE_REFUSAL_CLASSES: ReadonlySet<string> = new Set(["composition-leaf-refusal", "cwd-composition-ineligible"]);

/**
 * Model-facing prose. Deterministic, stable wording. It carries no matcher
 * internals, no command arguments, no paths and no bypass syntax: it names the
 * bounded surfaces that the incumbent authority already governs.
 *
 * The message MUST NOT claim that a reformulated request is automatically
 * allowed: the reformulated request is governed by the ordinary policy.
 */
export const COMPOSITION_REFORMULATION_MODEL_FACING_MESSAGE =
	"Host policy could not auto-approve this composed shell request under task-scope ALL: " +
	"a composed form cannot establish the workspace resource authority for its members. " +
	"Nothing was executed. Obtain the same facts through the already-authorized bounded " +
	"read operations (for example read_files, inspect_json or scoped_integrity_verify) " +
	"or as separate single commands; each request stays governed by the ordinary policy, " +
	"and any access whose authority is not established still requires operator consent.";

export interface CompositionReformulationContext {
	/**
	 * Structured refusal classification attached by the authoritative evaluator
	 * (`CommandDecision.refusalClasses`). Absent → no reformulation.
	 */
	refusalClasses?: ReadonlyArray<string>;
}

/**
 * Eligibility predicate. Returns the bounded prose reason iff the avoidable
 * opaque-composition class applies; returns null otherwise.
 *
 * FROZEN contract:
 *
 *   ELIGIBLE iff:
 *     1. decision.kind === "ask"
 *     2. decision.source === "host_mode_all_opaque_authority_indeterminate"
 *     3. hostAuthorization.mode === "all"
 *     4. context.refusalClasses is a NON-EMPTY set and EVERY class is an
 *        avoidable composition class
 *     5. (caller owns one-shot slot cardinality, DENY/R5 short-circuits and
 *         the existing safe-only reformulation family)
 */
export function isCompositionReformulatable(
	decision: CommandDecision,
	hostAuthorization: CommandHostAuthorization | undefined,
	context?: CompositionReformulationContext,
): string | null {
	if (decision.kind !== "ask") {
		return null;
	}
	if (decision.source !== "host_mode_all_opaque_authority_indeterminate") {
		return null;
	}
	if (hostAuthorization === undefined || hostAuthorization.mode !== "all") {
		return null;
	}
	const classes = context?.refusalClasses ?? decision.refusalClasses
	if (classes === undefined || classes.length === 0) {
		return null;
	}
	for (const cls of classes) {
		if (!AVOIDABLE_REFUSAL_CLASSES.has(cls)) {
			return null;
		}
	}
	return COMPOSITION_REFORMULATION_MODEL_FACING_MESSAGE;
}
