/**
 * ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01
 * W1a — REAL production-policy RED discriminators for Q1 and Q2.
 *
 * Q1 (P0): a NON-TOKEN-FAITHFUL typed subject loses the safe-rule match (the C1
 * guard withholds it) and then CONTINUES INTO the mode-ALL fallback, where the
 * only authority gate is the opaque-shell check. The withheld match means the
 * step-2 workspace realpath gate never fires, so an argv whose real operands
 * were never established reaches `host_mode_all` ALLOW — while the equal-display
 * shell string is refused by that very gate. That is a representation that
 * increases permission.
 *
 * Q2 (P0): the V2 parser/promotion and evidence path receives a FLATTENED
 * rendering for structured entries (`joinRunCommandsForParse` joins argv with
 * single spaces). The source digest is computed over that same flattened
 * rendering, so digest agreement proves agreement with the RENDERING, not with
 * the actual argv. A V2 promotion computed from the flattened parse can
 * therefore establish authority for an invocation with different token
 * boundaries than the one that will actually run.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — real `evaluateCommandPolicy`, real
 * `evaluateCommandRiskWithParser`, real `DEFAULT_COMMAND_HOST_ALLOW_RULES`,
 * real vendored parser-helper binary. No process is started.
 */

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { arch as processArch, platform as processPlatform } from "node:process";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { evaluateCommandRiskWithParser } from "../../runtime/command-policy/command-risk-internal";
import {
	type CommandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	evaluateCommandPolicy,
	renderNormalizedCommand,
	type WorkspacePathOperandEvidence,
} from "../../runtime/command-policy/index";
import { MvdanShHelper } from "../../runtime/command-policy/parser-helper/runtime";
import { sha256Hex } from "../../runtime/command-policy/structured-command-risk";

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

function allModeAuth(
	operands: readonly string[] | undefined,
): CommandHostAuthorization {
	return {
		mode: "all",
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [ROOT],
		cwd: ROOT,
		pathAuthorityEvidence:
			operands === undefined ? undefined : containedEvidence(operands),
	};
}

function safeOnlyAuth(
	operands: readonly string[] | undefined,
): CommandHostAuthorization {
	return {
		mode: "safe-only",
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [ROOT],
		cwd: ROOT,
		pathAuthorityEvidence:
			operands === undefined ? undefined : containedEvidence(operands),
	};
}

function evaluateWith(
	auth: CommandHostAuthorization,
	commands: readonly unknown[],
) {
	return evaluateCommandPolicy({
		toolInput: { commands },
		hostAuthorization: auth,
	});
}

describe("ACE-02-C2 W1a Q1 — non-token-faithful typed subject across the lattice", () => {
	it("RED-Q1: mode ALL does not grant the lossy-projection argv when the resource authority is missing", () => {
		// Display collision: the typed vector with ONE space-bearing operand and
		// the two-operand shell form share the display "cat a b".
		const lossyTyped = { command: "cat", args: ["a b"] };
		expect(renderNormalizedCommand(lossyTyped)).toBe("cat a b");

		// No path-authority evidence: the host established NOTHING about the
		// resource operands.
		const shell = evaluateWith(allModeAuth(undefined), ["cat a b"]);
		const typed = evaluateWith(allModeAuth(undefined), [lossyTyped]);

		// The shell form is refused by the step-2 workspace realpath gate:
		// the safe rule matched, so the gate fired and demanded evidence.
		expect(shell.decision.kind).toBe("ask");
		expect(shell.decision.source).toBe("host_workspace_realpath_authority");

		// SOUND invariant: the typed lossy-projection vector must NOT obtain,
		// through the withheld-match fallthrough, a permission the equal-display
		// shell form cannot obtain.
		expect(typed.decision.kind).toBe("ask");
	});

	it("RED-Q1: explicit empty argv token is not silently promoted by mode ALL", () => {
		const shellNoArgs = evaluateWith(allModeAuth(undefined), ["pwd"]);
		const typedEmpty = evaluateWith(allModeAuth(undefined), [
			{ command: "pwd", args: [""] },
		]);

		// The reviewed no-args shape is host-proven safe.
		expect(shellNoArgs.commands[0]!.matchedRuleSource).toBe("host_safe_pwd");

		// SOUND invariant: `pwd` with one EMPTY argument is a different argv
		// vector whose operand authority was never established by the gate.
		expect(typedEmpty.commands[0]!.matchedRuleSource).toBeUndefined();
		expect(typedEmpty.decision.kind).toBe("ask");
	});

	it("conserves the token-faithful typed positive under both safe-only and ALL", () => {
		const faithful = { command: "cat", args: ["a", "b"] };
		const safeOnly = evaluateWith(safeOnlyAuth(["a", "b"]), [faithful]);
		const all = evaluateWith(allModeAuth(["a", "b"]), [faithful]);

		expect(safeOnly.decision.kind).toBe("allow");
		expect(safeOnly.commands[0]!.matchedRuleSource).toBe("host_safe_cat");
		expect(all.decision.kind).toBe("allow");
		expect(all.commands[0]!.matchedRuleSource).toBe("host_safe_cat");
	});

	it("conserves hard-deny precedence over the non-token-faithful subject", () => {
		const auth: CommandHostAuthorization = {
			...allModeAuth(["a b"]),
			explicitDenyRules: [{ source: "host_hard_deny", pattern: /^\s*cat\s/u }],
		};
		const denied = evaluateWith(auth, [{ command: "cat", args: ["a b"] }]);
		expect(denied.decision.kind).toBe("deny");
		expect(denied.decision.source).toBe("host_hard_deny");
	});
});

/* ---------------------------------------------------------------------- *
 * Q2 — V2 promotion/evidence receives a FLATTENED rendering                *
 * ---------------------------------------------------------------------- */

type HelperPlatform =
	| "darwin-arm64"
	| "darwin-amd64"
	| "linux-amd64"
	| "linux-arm64"
	| "win32-x64"
	| null;

function detectHelperPlatform(): HelperPlatform {
	const p = processPlatform;
	const a = processArch;
	if (p === "darwin" && a === "arm64") return "darwin-arm64";
	if (p === "darwin" && (a === "x64" || a === "ia32")) return "darwin-amd64";
	if (p === "linux" && (a === "x64" || a === "ia32")) return "linux-amd64";
	if (p === "linux" && a === "arm64") return "linux-arm64";
	if (p === "win32" && (a === "x64" || a === "ia32")) return "win32-x64";
	return null;
}

function resolveSdkRoot(startDir: string): string {
	let dir = startDir;
	for (let i = 0; i < 12; i++) {
		const candidate = join(dir, "package.json");
		try {
			// eslint-disable-next-line @typescript-eslint/no-require-imports
			const pkg = require(candidate) as { name?: string };
			if (pkg && pkg.name === "@cline/core") {
				return dir;
			}
		} catch {
			// ignore
		}
		const parent = dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}
	return startDir;
}

const sdkRoot = resolveSdkRoot(dirname(fileURLToPath(import.meta.url)));
const HELPER_PLATFORM = detectHelperPlatform();
const HELPER_PATH = (() => {
	if (!HELPER_PLATFORM) return null;
	const ext = HELPER_PLATFORM === "win32-x64" ? ".exe" : "";
	const candidate = join(
		sdkRoot,
		"bin",
		"parser-helper",
		HELPER_PLATFORM,
		`cline-parser-helper${ext}`,
	);
	return existsSync(candidate) ? candidate : null;
})();

describe("ACE-02-C2 W1a Q2 — V2 promotion on the flattened rendering", () => {
	let helper: MvdanShHelper;

	beforeAll(() => {
		if (!HELPER_PATH) {
			throw new Error(
				`Vendored parser-helper binary missing for platform ${String(HELPER_PLATFORM)} at ${sdkRoot}/bin/parser-helper/`,
			);
		}
		helper = new MvdanShHelper({
			platform: HELPER_PLATFORM as NonNullable<HelperPlatform>,
			binaryPath: () => HELPER_PATH as string,
		});
	});

	it("RED-Q2: V2 does not promote a non-token-faithful typed subject from the flattened parse", async () => {
		// The invocation that will actually run delivers ONE operand: "a b".
		const toolInput = { commands: [{ command: "cat", args: ["a b"] }] };
		const parserResult = await helper.invoke(toolInput);
		expect(parserResult).not.toBeNull();

		// The parser was handed the FLATTENED rendering, so its parsed words
		// are the two operands "a" and "b" — a different argv from the one
		// that will actually be dispatched.
		expect(parserResult!.parseStatus).toBe("complete");
		expect(parserResult!.sourceSha256).toBe(
			// sha256 over the JOINED DISPLAY — not over the typed argv.
			sha256Hex(renderNormalizedCommand({ command: "cat", args: ["a b"] })),
		);

		// Host evidence is bound to the flattened operands ["a","b"] and IS
		// contained — but it is evidence for an invocation that is NOT the
		// typed subject's actual argv [cat, "a b"].
		const risk = evaluateCommandRiskWithParser({
			toolInput,
			hostAuthorization: safeOnlyAuth(["a", "b"]),
			parserResult,
		});

		// SOUND invariant: a digest over the flattened text does not establish
		// exact token boundaries, so V2 must not promote this subject.
		expect(risk.decision).not.toBe("allow");
	});

	it("RED-Q2: V2 does not promote a typed executable token that is not the proven executable", async () => {
		// The executable token itself carries a space: the host would exec a
		// binary literally named "echo hi", NOT `echo`.
		const toolInput = { commands: [{ command: "echo hi", args: [] }] };
		const parserResult = await helper.invoke(toolInput);
		expect(parserResult).not.toBeNull();
		expect(parserResult!.parseStatus).toBe("complete");

		const risk = evaluateCommandRiskWithParser({
			toolInput,
			hostAuthorization: safeOnlyAuth(undefined),
			parserResult,
		});

		// SOUND invariant: the promotion computed from the flattened parse
		// (`echo hi` = echo + arg `hi`) belongs to a DIFFERENT executable.
		expect(risk.decision).not.toBe("allow");
	});

	it("RED-Q2: V2 does not promote a corpus of non-token-faithful typed vectors", async () => {
		const vectors = [
			{ command: "echo", args: ["-n hello world"] },
			{ command: "echo", args: ["hello", ""] },
			{ command: "head", args: ["-20", ""] },
			{ command: "git", args: ["status --short"] },
		];
		const promoted: string[] = [];
		for (const vector of vectors) {
			const toolInput = { commands: [vector] };
			const parserResult = await helper.invoke(toolInput);
			const risk = evaluateCommandRiskWithParser({
				toolInput,
				hostAuthorization: safeOnlyAuth(undefined),
				parserResult,
			});
			if (risk.decision === "allow") {
				promoted.push(
					`${renderNormalizedCommand(vector)} => ${risk.decision}/${risk.source}`,
				);
			}
		}
		expect(promoted).toEqual([]);
	});
});
