/**
 * Model hint parsing for command-approval policy.
 *
 * ACT-CLINEMM-TOOL-COMMAND-APPROVAL-AUTHORITY01-CORRECTION02
 *
 * The model emits a `requires_approval` hint per command. The hint is
 * UNTRUSTED: it can only escalate, never weaken, host authority.
 *
 * Aggregation rule: ANY component hint = true  =>  effectiveEscalation = true.
 * Order-independent. A model that emits both true and false in the same call
 * cannot swallow the true.
 */

import type { NormalizedCommand } from "./command-policy-types";

/**
 * - true: this command wants approval
 * - false: this command does not want approval (host MAY ignore)
 * - undefined: not present or malformed (host MAY ignore)
 */
export type CommandModelHint = true | false | undefined;

export interface CommandModelHints {
	/**
	 * Per-command ordered list of hints. Multi-command aggregation rule:
	 *   ANY true => effective escalation = true
	 * Order-independent.
	 */
	perCommand: ReadonlyArray<CommandModelHint>;
	/**
	 * The aggregated effective escalation. true if ANY component is true.
	 * Cannot be weakened by setting `requires_approval=false` on another.
	 */
	effectiveEscalation: boolean;
}

/**
 * Parse `requires_approval` from a run_commands input shape.
 *
 * Walks every command in the input and returns one hint per command
 * plus the aggregated effective escalation.
 */
export function parseCommandModelHints(input: unknown): CommandModelHints {
	const hints: CommandModelHint[] = [];
	collectHints(input, hints);
	let effective = false;
	for (const h of hints) {
		if (h === true) {
			effective = true;
		}
	}
	return { perCommand: hints, effectiveEscalation: effective };
}

function collectHints(input: unknown, out: CommandModelHint[]): void {
	if (input == null) {
		return;
	}

	if (typeof input === "string") {
		out.push(undefined);
		return;
	}

	if (Array.isArray(input)) {
		for (const element of input) {
			collectHints(element, out);
		}
		return;
	}

	if (typeof input !== "object") {
		return;
	}

	const record = input as Record<string, unknown>;

	if ("command" in record || "args" in record) {
		out.push(extractHint(record));
	}

	if ("commands" in record && Array.isArray(record.commands)) {
		for (const element of record.commands) {
			collectHints(element, out);
		}
	}

	if ("cmd" in record) {
		collectHints(record.cmd, out);
	}
}

function extractHint(record: Record<string, unknown>): CommandModelHint {
	if ("requires_approval" in record) {
		const value = record.requires_approval;
		if (typeof value === "boolean") {
			return value;
		}
	}
	return undefined;
}

/**
 * Render a normalized command into a comparable string surface for rule
 * matching and safe-rule classification. Mirrors `formatRunCommandQuery()`
 * in `sdk/packages/core/src/extensions/tools/helpers.ts` but kept
 * dependency-free to avoid coupling the policy to the helper file.
 */
export function renderNormalizedCommand(cmd: NormalizedCommand): string {
	if (typeof cmd === "string") {
		return cmd;
	}
	const args = cmd.args ?? [];
	if (args.length === 0) {
		return cmd.command;
	}
	return `${cmd.command} ${args.join(" ")}`;
}

/**
 * ACT-CLINEMM-ACE-02-C1-EXACT-ARGV-AUTHORITY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01
 *
 * Whether `renderNormalizedCommand(cmd)` is a TOKEN-FAITHFUL projection of the
 * command's EXACT argv — i.e. whether splitting the rendered display on
 * whitespace recovers the argv's tokens, in order, with their boundaries
 * intact.
 *
 * The flattened display is a lossy projection. Joining argv with single
 * spaces erases the token boundaries:
 *
 *   { command: "cat", args: ["a b"] }    -> "cat a b"
 *   { command: "cat", args: ["a", "b"] } -> "cat a b"
 *   { command: "pwd", args: [""] }       -> "pwd "  (-> trimmed "pwd")
 *
 * The first and third vectors have a DIFFERENT token boundary / a DIFFERENT
 * arity from the reviewed shape the joined display happens to spell. A
 * classification computed from that display must never establish authority
 * for such an argv.
 *
 * A plain string command is its own subject (the host shell parses it), so it
 * is trivially faithful here.
 *
 * The predicate is exactly the disjointness condition the incumbent
 * whitespace-splitting consumers need, stated as a value rather than an
 * assumption:
 *
 *   faithful(command)  ==>  render(command).split(/\s+/).filter(nonEmpty)
 *                           ===  [command, ...args]
 *
 * which holds iff the executable token and every argument token are non-empty
 * and contain no whitespace. Under that condition the incumbent rule engine
 * and the incumbent whitespace operand extractor ARE the exact-argv
 * projection; outside it they are not, and callers MUST withhold positive
 * promotion instead of guessing.
 */
export function isArgvFaithfulProjection(cmd: NormalizedCommand): boolean {
	if (typeof cmd === "string") {
		return true;
	}
	// The executable token itself must be a single unbroken token, otherwise
	// the joined display cannot tell it apart from an argument.
	if (cmd.command.length === 0 || /\s/u.test(cmd.command)) {
		return false;
	}
	const args = cmd.args;
	if (args === undefined) {
		// Absent `args` renders to `cmd.command` alone; that is faithful.
		return true;
	}
	for (const arg of args) {
		// An EMPTY argument vanishes in the join and a WHITESPACE-bearing
		// argument splits into several tokens: both lose the boundary.
		if (arg.length === 0 || /\s/u.test(arg)) {
			return false;
		}
	}
	return true;
}
