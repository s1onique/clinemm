/**
 * ACT-CLINEMM-VTK-BWA-02-C2 — the STRUCTURED MANAGED-COMMAND JOIN decision
 * policy, extracted as a small pure deterministic function that the REAL join
 * seam in `vscode-run-commands-tool.ts` consumes.
 *
 * WHY IT EXISTS. The join seam previously decided its disposition with an
 * inline boolean plus an `if/else` over the `awaitTerminal` outcome. To
 * formally qualify that decision (SJ01–SJ09) and bind the verified Dafny model
 * to production, the smallest deterministic transition policy is extracted
 * here. `createVscodeShellExecutor` calls these functions; nothing in the
 * runtime behaviour changes — this is a pure refactor of the incumbent
 * decision.
 *
 * THIS FILE IS NOT A VERIFICATION SELECTOR. It contains no test-only branch:
 * the production call and the correspondence differential call the SAME
 * functions over the same normalized domain.
 */

/** The normalized invocation mode selected by the host policy. */
export type StructuredJoinMode = "yield" | "join"

/** The outcome of `CommandJobManager.awaitTerminal` for the joined job. */
export type StructuredJoinAwaitOutcome = "ok" | "unknown_job" | "await_interrupted" | "await_bound_exceeded"

/**
 * The normalized inputs of the join decision. `startRunning` is
 * `start.state === "running"` at the join seam.
 */
export interface StructuredJoinDecisionInput {
	readonly mode: StructuredJoinMode
	readonly notify: boolean
	readonly startRunning: boolean
	readonly awaitOutcome: StructuredJoinAwaitOutcome
}

/**
 * The STABLE observable disposition class the join decision produces. These
 * three classes are exactly the ones the verified Dafny model distinguishes
 * (`yield_running`, `join_terminal`, `join_unavailable`).
 */
export type StructuredJoinDisposition = "yield_running" | "join_terminal" | "join_unavailable"

/**
 * Whether the join branch is ENTERED: an admitted join requires the host to
 * have authorized `join`, the invocation to be an ordinary (non-notify)
 * invocation, and the command to still be running at the soft wait budget.
 *
 * This is the exact guard the production seam used inline; extracting it makes
 * the decision the single source of truth for production and the differential.
 */
export function isStructuredJoinAdmitted(input: {
	readonly mode: StructuredJoinMode
	readonly notify: boolean
	readonly startRunning: boolean
}): boolean {
	return input.mode === "join" && !input.notify && input.startRunning
}

/**
 * The full normalized disposition of the join decision:
 *
 *   - an invocation that is NOT an admitted join keeps the incumbent running
 *     envelope (`yield_running`);
 *   - an admitted join whose `awaitTerminal` returned `ok` absorbs the terminal
 *     snapshot (`join_terminal`);
 *   - an admitted join whose `awaitTerminal` returned a non-OK result is a
 *     TRUTHFUL unavailable disposition (`join_unavailable`) — never detachment,
 *     never success, never a guessed terminal state.
 */
export function resolveStructuredJoinDisposition(input: StructuredJoinDecisionInput): StructuredJoinDisposition {
	if (!isStructuredJoinAdmitted({ mode: input.mode, notify: input.notify, startRunning: input.startRunning })) {
		return "yield_running"
	}
	return input.awaitOutcome === "ok" ? "join_terminal" : "join_unavailable"
}
