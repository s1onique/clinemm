/**
 * ACT-CLINEMM-ACE-02-C1-EXACT-ARGV-AUTHORITY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01
 * W1a — REAL production-policy RED discriminator for the exact-argv authority
 * subject.
 *
 * P0 under test:
 *   "a classification of a flattened display must never establish authority
 *    for an argv vector with different token boundaries or semantics."
 *
 * The typed route introduced by ACE-02 delivers `{command, args}` to the
 * background receiver as executable + exact argv (NO shell rendering). The
 * incumbent policy, however, classifies a structured command through
 * `renderNormalizedCommand()`, which JOINS the argv with single spaces:
 *
 *   { command: "cat", args: ["a b"] }   ->  "cat a b"
 *   { command: "cat", args: ["a", "b"] } ->  "cat a b"
 *
 * Those two are DIFFERENT invocations (`cat` with one space-bearing operand
 * vs `cat` with two operands), yet the joined display is one string. Every
 * authority-sensitive consumer of that display — the positive safe-rule
 * matcher and the R0 path-operand extractor — therefore evaluates a subject
 * that is not the argv that will actually run.
 *
 * These tests assert the SOUND invariant. They are RED against the unmodified
 * production policy and are the causal discriminator for the bounded repair.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — real `evaluateCommandPolicy` + real
 * `DEFAULT_COMMAND_HOST_ALLOW_RULES` + real R0 evidence shape, on
 * fixture-owned paths. No process is started.
 */

import { describe, expect, it } from "vitest";
import {
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	evaluateCommandPolicy,
	extractR0PathOperands,
	findSafeRuleMatch,
	renderNormalizedCommand,
	type CommandHostAuthorization,
	type WorkspacePathOperandEvidence,
} from "../../runtime/command-policy/index";

// Fixture-owned, benign workspace root. Nothing here touches the filesystem:
// the policy is pure and consumes only the host-produced evidence object.
const ROOT = "/ws/root";

function containedEvidence(operands: readonly string[]) {
	return {
		roots: [ROOT],
		cwd: ROOT,
		operands: operands.map<WorkspacePathOperandEvidence>((operand) => ({
			operand,
			resolvedRealPath: `${ROOT}/${operand}`,
			contained: true,
			reason: "resolved-and-contained",
		})),
	};
}

function safeOnlyAuth(
	operands: readonly string[],
): CommandHostAuthorization {
	return {
		mode: "safe-only",
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [ROOT],
		cwd: ROOT,
		pathAuthorityEvidence: containedEvidence(operands),
	};
}

function evaluate(commands: readonly unknown[], operands: readonly string[]) {
	return evaluateCommandPolicy({
		toolInput: { commands },
		hostAuthorization: safeOnlyAuth(operands),
	});
}

describe("ACE-02-C1 W1a — exact argv authority subject (real production policy)", () => {
	it("RED-Q02: the R0 operand inventory of a space-bearing argv is NOT derived from its own argv", () => {
		// The invocation that will actually run is `cat` with ONE operand
		// whose literal name contains a space.
		const oneOperandArgv = { command: "cat", args: ["a b"] };
		// The reviewed two-operand shape.
		const twoOperandArgv = { command: "cat", args: ["a", "b"] };

		// Display collision (the lossy projection) — both render identically.
		expect(renderNormalizedCommand(oneOperandArgv)).toBe("cat a b");
		expect(renderNormalizedCommand(twoOperandArgv)).toBe("cat a b");

		// SOUND invariant: the authority operand inventory must be the argv's
		// own operands. The one-operand vector has exactly one operand.
		expect(
			extractR0PathOperands(oneOperandArgv, "host_safe_cat"),
		).toEqual(["a b"]);
	});
	it("RED-Q02/Q03: a flattened classification does not establish authority for the space-bearing vector", () => {
		// The typed vector's actual argv has ONE operand: "a b".
		const typed = evaluate([{ command: "cat", args: ["a b"] }], ["a", "b"]);
		// The shell-safe equivalent a model would have to write today.
		const shell = evaluate(["cat 'a b'"], []);

		// The shell form is refused (the rule's operand class excludes the
		// quote characters), so it falls through to ASK.
		expect(shell.decision.kind).toBe("ask");

		// SOUND invariant: the typed form must NOT obtain a permission the
		// equivalent shell invocation cannot obtain. Its real operand was
		// never established by the path-authority gate.
		expect(typed.decision.kind).toBe("ask");
	});
	it("RED-Q02: an explicit empty argv token is not collapsed into the reviewed no-args subject", () => {
		const withEmptyToken = evaluate([{ command: "pwd", args: [""] }], []);
		const noArgs = evaluate([{ command: "pwd", args: [] }], []);

		// The reviewed shape `pwd` (no operands) is positively classified.
		expect(noArgs.commands[0]!.matchedRuleSource).toBe("host_safe_pwd");

		// SOUND invariant: `pwd` with one EMPTY argument is a distinct argv
		// vector and must not borrow the reviewed no-args classification.
		expect(withEmptyToken.commands[0]!.matchedRuleSource).toBeUndefined();
	});
	it("RED-Q02: distinct token boundaries with the same joined display do not share a classification", () => {
		const oneArgWithSpace = { command: "git", args: ["status --short"] };
		const twoArgs = { command: "git", args: ["status", "--short"] };

		expect(renderNormalizedCommand(oneArgWithSpace)).toBe(
			renderNormalizedCommand(twoArgs),
		);

		const oneMatch = findSafeRuleMatch(
			oneArgWithSpace,
			DEFAULT_COMMAND_HOST_ALLOW_RULES,
		);
		const twoMatch = findSafeRuleMatch(twoArgs, DEFAULT_COMMAND_HOST_ALLOW_RULES);

		// The reviewed shape is the TWO-argument argv.
		expect(twoMatch?.source).toBe("host_safe_git_status");

		// SOUND invariant: the one-argument vector (a single argument
		// literally containing a space) is not that reviewed shape.
		expect(oneMatch?.source).not.toBe("host_safe_git_status");
	});
});
