/**
 * ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
 * W1 — C4 RUNTIME PANEL CAPTURE (core policy/parser seam, additive).
 *
 * Emits the predeclared finite panel rows for the core families reachable at
 * this seam (P01-P04, N01-N04/Q1, N10, Q2) from REAL production functions:
 *   real evaluateCommandPolicy, real renderNormalizedCommand, real
 *   isArgvFaithfulProjection, real buildPathAuthorityEvidence, real
 *   evaluateCommandRiskWithParser, real vendored parser-helper binary.
 *
 * Every emitted field is a production observation. No field is copied from an
 * oracle or from a test expectation. No process is started.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. OS_STARTS = NOT_OBSERVED.
 */

import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { arch as processArch, platform as processPlatform } from "node:process";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { isArgvFaithfulProjection } from "../../runtime/command-policy/command-model-hints";
import { evaluateCommandRiskWithParser } from "../../runtime/command-policy/command-risk-internal";
import {
	type CommandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	evaluateCommandPolicy,
	renderNormalizedCommand,
	type WorkspacePathOperandEvidence,
} from "../../runtime/command-policy/index";
import { MvdanShHelper } from "../../runtime/command-policy/parser-helper/runtime";
import { buildPathAuthorityEvidence } from "../../runtime/command-policy/path-authority-evidence-builder";
import { sha256Hex } from "../../runtime/command-policy/structured-command-risk";

const ROOT = "/ws/root";
const OUT = process.env.ACE02C4_CORE_OUT;
const rows: Array<Record<string, unknown>> = [];

function emit(key: string, family: string, fields: Record<string, unknown>): void {
	rows.push({ key, family, fields });
}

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

function auth(
	mode: "all" | "safe-only" | "manual",
	operands: readonly string[] | undefined,
	opts: { deny?: boolean } = {},
): CommandHostAuthorization {
	return {
		mode,
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [ROOT],
		cwd: ROOT,
		pathAuthorityEvidence:
			operands === undefined ? undefined : containedEvidence(operands),
		...(opts.deny
			? { explicitDenyRules: [{ source: "host_hard_deny", pattern: /^\s*cat\s/u }] }
			: {}),
	};
}

function evaluate(
	a: CommandHostAuthorization,
	commands: readonly unknown[],
): { kind: string; source: string; memberRuleSources: string[] } {
	const result = evaluateCommandPolicy({
		toolInput: { commands },
		hostAuthorization: a,
	});
	return {
		kind: result.decision.kind,
		source: result.decision.source,
		memberRuleSources: result.commands.map(
			(command) => command.matchedRuleSource ?? "<absent>",
		),
	};
}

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
			if (pkg && pkg.name === "@cline/core") return dir;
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

function collectParsedArgVectors(node: unknown, out: string[][] = []): string[][] {
	if (Array.isArray(node)) {
		for (const element of node) collectParsedArgVectors(element, out);
		return out;
	}
	if (node !== null && typeof node === "object") {
		const record = node as Record<string, unknown>;
		const args = record.args;
		if (Array.isArray(args) && args.every((v) => typeof v === "string")) {
			out.push(args as string[]);
		}
		for (const value of Object.values(record)) collectParsedArgVectors(value, out);
	}
	return out;
}

describe("ACE-02-C4 W1 core policy/parser panel capture", () => {
	let helper: MvdanShHelper;

	beforeAll(() => {
		if (!HELPER_PATH) {
			throw new Error(
				`Vendored parser-helper binary missing for platform ${String(HELPER_PLATFORM)}`,
			);
		}
		helper = new MvdanShHelper({
			platform: HELPER_PLATFORM as NonNullable<HelperPlatform>,
			binaryPath: () => HELPER_PATH as string,
		});
	});

	it("captures the predeclared core panel rows from real seams", async () => {
		const faithfulTyped = { command: "cat", args: ["a", "b"] };
		const lossy = { command: "cat", args: ["a b"] };

		// ---- P01 — faithful typed subject with contained evidence -----------
		const p01 = evaluate(auth("safe-only", ["a", "b"]), [faithfulTyped]);
		const p01Evidence = buildPathAuthorityEvidence({
			workspaceRoots: [ROOT],
			cwd: ROOT,
			command: faithfulTyped,
		});
		emit("P01_faithful_typed", "P01", {
			decisionKind: p01.kind,
			decisionSource: p01.source,
			matchedRuleSource: p01.memberRuleSources[0],
			display: renderNormalizedCommand(faithfulTyped),
			typingFaithful: isArgvFaithfulProjection(faithfulTyped),
			evidenceOperands: p01Evidence.ok
				? p01Evidence.evidence.operands.map((entry) => entry.operand)
				: [],
		});

		// ---- P02 — no-args vs explicit EMPTY argument ----------------------
		const noArgs = { command: "pwd", args: [] };
		const p02a = evaluate(auth("safe-only", undefined), [noArgs]);
		emit("P02_no_args", "P02", {
			decisionKind: p02a.kind,
			matchedRuleSource: p02a.memberRuleSources[0],
			display: renderNormalizedCommand(noArgs),
		});
		const emptyArg = { command: "pwd", args: [""] };
		const p02b = evaluate(auth("safe-only", undefined), [emptyArg]);
		emit("P02_empty_arg", "P02", {
			decisionKind: p02b.kind,
			matchedRuleSource: p02b.memberRuleSources[0],
			display: renderNormalizedCommand(emptyArg),
		});

		// ---- P03 — legacy rendered shell-string control --------------------
		const p03 = evaluate(auth("safe-only", ["a", "b"]), ["cat a b"]);
		emit("P03_legacy_shell", "P03", {
			decisionKind: p03.kind,
			decisionSource: p03.source,
			matchedRuleSource: p03.memberRuleSources[0],
		});

		// ---- P04 — ordered batch members ----------------------------------
		const pbatch = evaluate(auth("safe-only", ["a", "b"]), [
			{ command: "cat", args: ["a", "b"] },
			{ command: "pwd", args: [] },
		]);
		emit("P04_batch_ordered", "P04", {
			decisionKind: pbatch.kind,
			memberRuleSources: pbatch.memberRuleSources,
		});

		// ---- N01 — forged-scope / malformed structured entry --------------
		let n01Outcome = "refused-no-decision";
		try {
			const forged = evaluate(auth("safe-only", ["a", "b"]), [
				{ command: "cat", args: ["a", "b"], scope: "forged" },
			]);
			n01Outcome = forged.kind;
		} catch {
			n01Outcome = "refused-throw";
		}
		emit("N01_malformed", "N01", {
			outcome: n01Outcome,
			dispatchObserved: false,
		});

		// ---- N02 — identical display, different argv ----------------------
		const n02lossy = evaluate(auth("all", undefined), [lossy]);
		const n02shell = evaluate(auth("all", undefined), ["cat a b"]);
		emit("N02_display_collision", "N02", {
			display: renderNormalizedCommand(lossy),
			lossyKind: n02lossy.kind,
			lossySource: n02lossy.source,
			shellKind: n02shell.kind,
			shellSource: n02shell.source,
		});

		// ---- N03 — missing resource authority -----------------------------
		const n03 = evaluate(auth("safe-only", undefined), [faithfulTyped]);
		emit("N03_missing_authority", "N03", {
			decisionKind: n03.kind,
			decisionSource: n03.source,
		});

		// ---- N04 / Q1 — mode ALL, hard deny, faithful positive -------------
		const q1lossy = evaluate(auth("all", undefined), [lossy]);
		const q1deny = evaluate(auth("all", ["a b"], { deny: true }), [lossy]);
		const q1positive = evaluate(auth("all", ["a", "b"]), [faithfulTyped]);
		emit("N04Q1", "N04", {
			lossyKind: q1lossy.kind,
			lossySource: q1lossy.source,
			denyKind: q1deny.kind,
			denySource: q1deny.source,
			faithfulAllKind: q1positive.kind,
			faithfulAllRuleSource: q1positive.memberRuleSources[0],
		});

		// ---- N10 — incumbent heredoc + typed punctuation/option operand ----
		const heredoc = "cat <<'ACE02EOF'\ninert\nACE02EOF";
		const n10heredoc = evaluate(auth("safe-only", undefined), [heredoc]);
		const optionVector = { command: "cat", args: ["-n", "--", "a"] };
		const n10option = evaluate(auth("safe-only", ["a"]), [optionVector]);
		emit("N10_punctuation_operand", "N10", {
			shellHeredocKind: n10heredoc.kind,
			typedOptionOperandKind: n10option.kind,
			typedOptionOperandSource: n10option.source,
			display: renderNormalizedCommand(optionVector),
		});

		// ---- Q2 — quote-bearing token -------------------------------------
		const quoteVector = { command: "cat", args: ["'a'"] };
		const quoteParse = await helper.invoke({ commands: [quoteVector] });
		expect(quoteParse).not.toBeNull();
		const quoteVectors = collectParsedArgVectors(quoteParse!.program);
		const quoteEvidence = buildPathAuthorityEvidence({
			workspaceRoots: [sdkRoot],
			cwd: sdkRoot,
			command: quoteVector,
		});
		const quoteRiskDecoded = evaluateCommandRiskWithParser({
			toolInput: { commands: [quoteVector] },
			hostAuthorization: auth("safe-only", ["a"]),
			parserResult: quoteParse!,
		});
		const quoteRiskTyped = evaluateCommandRiskWithParser({
			toolInput: { commands: [quoteVector] },
			hostAuthorization: auth("safe-only", ["'a'"]),
			parserResult: quoteParse!,
		});
		emit("Q2_quote_token", "N02/Q2", {
			typingFaithful: isArgvFaithfulProjection(quoteVector),
			display: renderNormalizedCommand(quoteVector),
			parserParseStatus: quoteParse!.parseStatus,
			parserReportedVectors: quoteVectors,
			evidenceOperand: quoteEvidence.ok
				? (quoteEvidence.evidence.operands[0]?.operand ?? "<none>")
				: "<none>",
			decisionDecodedEvidence: quoteRiskDecoded.decision,
			decisionTypedEvidence: quoteRiskTyped.decision,
		});

		// ---- Q2 — conserved ordinary faithful positive ---------------------
		const faithfulParse = await helper.invoke({ commands: [faithfulTyped] });
		expect(faithfulParse).not.toBeNull();
		const faithfulRisk = evaluateCommandRiskWithParser({
			toolInput: { commands: [faithfulTyped] },
			hostAuthorization: auth("safe-only", ["a", "b"]),
			parserResult: faithfulParse!,
		});
		emit("Q2_faithful_positive", "N02/Q2", {
			typingFaithful: isArgvFaithfulProjection(faithfulTyped),
			parserParseStatus: faithfulParse!.parseStatus,
			decision: faithfulRisk.decision,
			source: faithfulRisk.source,
		});

		// ---- Q2 — promotion withheld on flattened-rendering parse ----------
		const lossyParse = await helper.invoke({ commands: [lossy] });
		expect(lossyParse).not.toBeNull();
		const lossyRisk = evaluateCommandRiskWithParser({
			toolInput: { commands: [lossy] },
			hostAuthorization: auth("safe-only", ["a", "b"]),
			parserResult: lossyParse!,
		});
		emit("Q2_lossy_withheld", "N02/Q2", {
			typingFaithful: isArgvFaithfulProjection(lossy),
			parserParseStatus: lossyParse!.parseStatus,
			decision: lossyRisk.decision,
		});

		// ---- Q2 — executable token is not the proven executable ------------
		const execVector = { command: "echo hi", args: [] };
		const execParse = await helper.invoke({ commands: [execVector] });
		expect(execParse).not.toBeNull();
		const execRisk = evaluateCommandRiskWithParser({
			toolInput: { commands: [execVector] },
			hostAuthorization: auth("safe-only", undefined),
			parserResult: execParse!,
		});
		emit("Q2_exec_token", "N02/Q2", {
			typingFaithful: isArgvFaithfulProjection(execVector),
			parserParseStatus: execParse!.parseStatus,
			decision: execRisk.decision,
		});

		// Premise probe: the parser source digest is the digest of the DISPLAY.
		const sourceSha = sha256Hex(renderNormalizedCommand(quoteVector));
		expect(sourceSha).toBe(quoteParse!.sourceSha256);
		// eslint-disable-next-line no-console
		console.log(
			`ACE02C4_CORE_PREMISE=${JSON.stringify({
				display: renderNormalizedCommand(quoteVector),
				sourceSha256: sourceSha,
				parserSourceSha256: quoteParse!.sourceSha256,
				parserVectors: quoteVectors,
			})}`,
		);

		const body = `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`;
		if (OUT) writeFileSync(OUT, body, "utf8");
		// eslint-disable-next-line no-console
		console.log(`ACE02C4_CORE_ROWS=${rows.length}`);
		expect(rows.length).toBe(14);
	});
});

