/**
 * ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01
 * W1a — E2 PRODUCTION-PREMISE DISCRIMINATOR (bounded, additive).
 *
 * Review finding E2: the sealed C2 model premise `parserSubjectFaithful`
 * (= `normalized.every(isArgvFaithfulProjection)`) is a WHITESPACE/token-boundary
 * roundtrip predicate. The formal model treats it as establishing that the
 * PARSED subject IS the actual typed subject. Shell word construction applies
 * QUOTE REMOVAL and ESCAPE processing ON TOP of tokenization, so a token that
 * is boundary-clean (no whitespace, non-empty) can still DECODE to a different
 * word than the argv token the process will actually receive.
 *
 * This witness observes the real seams (real vendored parser-helper binary,
 * real `isArgvFaithfulProjection`, real `evaluateCommandRiskWithParser`, real
 * `buildPathAuthorityEvidence`). NO process is started and no external resource
 * is touched; the evidence builder only realpaths a path that does not exist
 * (expected ENOENT).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. OS_STARTS = NOT_OBSERVED.
 */

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { arch as processArch, platform as processPlatform } from "node:process";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { isArgvFaithfulProjection } from "../../runtime/command-policy/command-model-hints";
import { evaluateCommandRiskWithParser } from "../../runtime/command-policy/command-risk-internal";
import {
	type CommandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	renderNormalizedCommand,
	type WorkspacePathOperandEvidence,
} from "../../runtime/command-policy/index";
import { MvdanShHelper } from "../../runtime/command-policy/parser-helper/runtime";
import { buildPathAuthorityEvidence } from "../../runtime/command-policy/path-authority-evidence-builder";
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

/** Collect every `args: string[]` vector the parser emitted, in document order. */
function collectParsedArgVectors(
	node: unknown,
	out: string[][] = [],
): string[][] {
	if (Array.isArray(node)) {
		for (const element of node) {
			collectParsedArgVectors(element, out);
		}
		return out;
	}
	if (node !== null && typeof node === "object") {
		const record = node as Record<string, unknown>;
		const args = record.args;
		if (Array.isArray(args) && args.every((v) => typeof v === "string")) {
			out.push(args as string[]);
		}
		for (const value of Object.values(record)) {
			collectParsedArgVectors(value, out);
		}
	}
	return out;
}

describe("ACE-02-C3 W1a E2 — parser-subject fidelity vs shell word construction", () => {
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

	it("OBSERVES the C1 guard admitting a quote-bearing token while the parser decodes a DIFFERENT word", async () => {
		// The argv token the process receives VERBATIM on the direct-argv route.
		// Boundary-clean: non-empty, no whitespace.
		const typed = { command: "cat", args: ["'a'"] };

		// (1) The shipped C1 premise predicate says this subject IS a
		//     token-faithful projection.
		expect(isArgvFaithfulProjection(typed)).toBe(true);

		// (2) The flattened display the parser actually receives.
		expect(renderNormalizedCommand(typed)).toBe("cat 'a'");

		// (3) The real parser-helper applies shell QUOTE REMOVAL: the word it
		//     reports is `a`, NOT the argv token `'a'`.
		const parserResult = await helper.invoke({ commands: [typed] });
		expect(parserResult).not.toBeNull();
		expect(parserResult!.parseStatus).toBe("complete");
		expect(parserResult!.sourceSha256).toBe(
			sha256Hex(renderNormalizedCommand(typed)),
		);

		const vectors = collectParsedArgVectors(parserResult!.program);
		expect(vectors.length).toBeGreaterThan(0);
		expect(vectors).toContainEqual(["a"]);
		expect(vectors).not.toContainEqual(["'a'"]);

		// (4) The REAL production evidence producer derives operands from the
		//     TYPED tokens, so it reports `'a'` — a DIFFERENT operand identity
		//     from the parsed word compared by the promotion/evidence binder.
		const built = buildPathAuthorityEvidence({
			workspaceRoots: [sdkRoot],
			cwd: sdkRoot,
			command: typed,
		});
		const produced = built.ok
			? built.evidence.operands.map((entry) => entry.operand)
			: null;
		// eslint-disable-next-line no-console
		console.log(
			JSON.stringify({
				probe: "E2-parser-fidelity",
				typedArgv: ["cat", "'a'"],
				display: renderNormalizedCommand(typed),
				isArgvFaithfulProjection: true,
				parserParseStatus: parserResult!.parseStatus,
				parserSourceDigestIsDisplayDigest: true,
				parserReportedArgVectors: vectors,
				productionEvidenceCommandInput: built.ok
					? built.evidence.command
					: null,
				productionEvidenceOperands: produced,
				productionEvidenceOk: built.ok,
			}),
		);
		expect(built.ok).toBe(true);
		if (built.ok) {
			expect(built.evidence.operands.map((entry) => entry.operand)).toEqual([
				"'a'",
			]);
		}
	});

	it("SOUNDNESS: a quote-decoded operand does not obtain promotion from evidence bound to the DECODED word", async () => {
		const typed = { command: "cat", args: ["'a'"] };
		const parserResult = await helper.invoke({ commands: [typed] });

		// Evidence the host could hold for the DECODED operand `a`.
		const riskDecoded = evaluateCommandRiskWithParser({
			toolInput: { commands: [typed] },
			hostAuthorization: safeOnlyAuth(["a"]),
			parserResult,
		});
		// Evidence the host holds for the ACTUAL typed operand `'a'`.
		const riskTyped = evaluateCommandRiskWithParser({
			toolInput: { commands: [typed] },
			hostAuthorization: safeOnlyAuth(["'a'"]),
			parserResult,
		});
		// eslint-disable-next-line no-console
		console.log(
			JSON.stringify({
				probe: "E2-quote-decoded-promotion",
				decisionWithEvidenceForDecodedWord: {
					decision: riskDecoded.decision,
					source: riskDecoded.source,
					disposition: riskDecoded.disposition,
				},
				decisionWithEvidenceForTypedToken: {
					decision: riskTyped.decision,
					source: riskTyped.source,
					disposition: riskTyped.disposition,
				},
			}),
		);

		// Sound invariant: authority established for `a` must never authorize a
		// dispatch of the different argv token `'a'`.
		expect(riskDecoded.decision).not.toBe("allow");
	});
});
