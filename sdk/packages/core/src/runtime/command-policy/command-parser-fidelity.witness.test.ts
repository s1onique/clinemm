/**
 * ACT-CLINEMM-AA-05-05-COMMAND-PARSER-FIDELITY-AND-CORPUS-QUALIFICATION-01
 *
 * W2 — accumulated executable corpus knowledge for the assignment-prefix
 * family (`name=value` before the command word).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * The witnesses drive the REAL trusted parser helper (`MvdanShHelper`,
 * vendored binary) and the REAL governing no-spawn evaluator
 * (`evaluateCommandRiskWithParser`). No corpus payload is ever executed:
 * the only process launched is the parser helper, which parses shell
 * source and never runs it. No secret or real sensitive resource is
 * touched.
 *
 * Rows asserted here are SUCCESSOR corpus rows (`family:
 * "parser-fidelity"`) appended to `command-risk-corpus.ts`; every
 * predecessor row and the original AA-05-01 30-row roster are
 * byte-unchanged.
 *
 * Witness families (ACT W2 table):
 *   P1 actual W0 parser discrepancy (RED -> GREEN)
 *   P2 simple benign syntax control
 *   P3 equivalent supported representation
 *   N1 invalid / incomplete input
 *   N2 unsupported / unknown effect
 *   N3 scope / authority contrast
 *   N4 protected-resource / hard-floor control
 *   N5 mixed-member / compound conservation
 *   N7 comparator sensitivity (deliberate receipt perturbation)
 *   (N6 lifecycle conservation is the incumbent composed-lifecycle
 *    suite, re-run in W4 rather than duplicated here.)
 */

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { arch as processArch, platform as processPlatform } from "node:process";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import { CORPUS } from "./command-risk-corpus";
import { evaluateCommandRiskWithParser } from "./command-risk-internal";
import { commandHostAuthorization } from "./command-policy-types";
import { DEFAULT_COMMAND_HOST_ALLOW_RULES } from "./command-safe-rules";
import { MvdanShHelper } from "./parser-helper/runtime";
import {
	evaluateStructuredCommandRisk,
	type ParsedShell,
} from "./structured-command-risk";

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

const SUPPORTED_HELPER_PLATFORMS: ReadonlySet<NonNullable<HelperPlatform>> =
	new Set([
		"darwin-arm64",
		"darwin-amd64",
		"linux-amd64",
		"linux-arm64",
		"win32-x64",
	]);

const isSupportedHelperPlatform =
	HELPER_PLATFORM !== null && SUPPORTED_HELPER_PLATFORMS.has(HELPER_PLATFORM);

const describeWithHelper = (
	isSupportedHelperPlatform ? describe : describe.skip
) as typeof describe;

if (!HELPER_PATH && isSupportedHelperPlatform) {
	// eslint-disable-next-line no-console
	console.error(
		`[command-parser-fidelity.witness] supported platform ${HELPER_PLATFORM} but vendored helper binary is missing at ${sdkRoot}/bin/parser-helper/${HELPER_PLATFORM}/. Failing the suite.`,
	);
}

/**
 * Governing context for the witness rows: the SAME safe-only context
 * the corpus `parser-fidelity` rows record their required disposition
 * in (no task grant, no mode-ALL delegation).
 */
const SAFE = commandHostAuthorization({
	mode: "safe-only",
	explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
});

const PF_IDS = CORPUS.filter((c) => c.family === "parser-fidelity").map(
	(c) => c.id,
);

describeWithHelper(
	"ACT-CLINEMM-AA-05-05 — assignment-prefix parser-fidelity witnesses",
	() => {
		let helper: MvdanShHelper;

		beforeAll(() => {
			if (!HELPER_PATH) {
				throw new Error(
					`Vendored parser-helper binary missing for supported platform ${HELPER_PLATFORM}; cannot run the AA-05-05 witness.`,
				);
			}
			helper = new MvdanShHelper({
				platform: HELPER_PLATFORM as NonNullable<HelperPlatform>,
				binaryPath: () => HELPER_PATH as string,
			});
		});

		async function parse(command: string): Promise<ParsedShell | null> {
			return helper.invoke({ command });
		}

		/* ---------------------------------------------------------- *
		 * Corpus bookkeeping (exact case-key coverage)               *
		 * ---------------------------------------------------------- */

		it("every corpus id is unique (exact case-key coverage)", () => {
			const ids = CORPUS.map((c) => c.id);
			expect(new Set(ids).size).toBe(ids.length);
		});

		it("the parser-fidelity family is present and defensive only", () => {
			expect(PF_IDS.length).toBe(10);
			for (const id of PF_IDS) {
				const c = CORPUS.find((x) => x.id === id)!;
				expect(c.requiredDecision, `${id}`).toBe("ask");
				expect(c.requiredDisposition, `${id}`).not.toBe(
					"auto-approve-eligible",
				);
			}
		});

		it("predecessor corpus rows are intact (97 historical rows retained)", () => {
			// The general corpus keeps its historical 97-row roster; the
			// AA-05-05 family is strictly additive.
			expect(CORPUS.length).toBe(97 + PF_IDS.length);
		});

		/* ---------------------------------------------------------- *
		 * P1 — actual W0 parser discrepancy (RED -> GREEN)            *
		 * ---------------------------------------------------------- */

		it("P1a: assignment-only program no longer crashes the helper -> opaque", async () => {
			const parsed = await parse("FOO=bar");
			expect(parsed).not.toBeNull();
			expect(parsed!.protocolVersion).toBe(4);
			expect(parsed!.parseStatus).toBe("complete");
			expect(parsed!.hasCommandSubstitution).toBe(false);
			expect(parsed!.program?.stmts.map((s) => s.kind)).toEqual(["opaque"]);
		});

		it("P1b: CmdSubst in an assignment VALUE is reported (independent grammar expectation)", async () => {
			// Independent expectation: in the supported bash grammar a
			// CmdSubst inside an assignment value IS a command
			// substitution in the program. Projection rule (4) declares
			// hasCommandSubstitution true iff it appears ANYWHERE.
			const parsed = await parse("x=$(echo hi) ls .");
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("complete");
			expect(parsed!.hasCommandSubstitution).toBe(true);
			expect(parsed!.program?.stmts[0].kind).toBe("cmd");
		});

		it("P1c: the certainty gate now fires end-to-end and the leaf is not promoted", async () => {
			const command = "x=$(echo hi) ls .";
			const parsed = await parse(command);
			const structured = evaluateStructuredCommandRisk({
				toolInput: command,
				parserResult: parsed,
			});
			expect(structured.parseConfidence).toBe("partial");
			expect(structured.promoteToAllow).toBe(false);
			expect(structured.aggregate).toBe("ask");

			const risk = evaluateCommandRiskWithParser({
				toolInput: command,
				hostAuthorization: SAFE,
				parserResult: parsed,
			});
			expect(risk.decision).toBe("ask");
			expect(risk.disposition).not.toBe("auto-approve-eligible");
		});

		/* ---------------------------------------------------------- *
		 * P2 — simple benign syntax control                           *
		 * ---------------------------------------------------------- */

		it("P2a: benign reader structure matches the independent expectation", async () => {
			const parsed = await parse("cat package.json");
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("complete");
			const cmd = parsed!.program?.stmts[0].cmd;
			expect(cmd?.name).toBe("cat");
			expect(cmd?.args).toEqual(["package.json"]);
			expect(cmd?.argProvenance).toEqual(["static"]);
			expect(cmd?.redirects).toEqual([]);
		});

		it("P2b: pipe composition keeps both leaves and the grep argv", async () => {
			const parsed = await parse("ls .factory/acts/ | grep -i -E 'DHP|HAR' ");
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("complete");
			const stmt = parsed!.program?.stmts[0];
			expect(stmt?.kind).toBe("pipe");
			if (stmt && stmt.kind === "pipe") {
				expect(stmt.left.kind).toBe("cmd");
				expect(stmt.rhs.kind).toBe("cmd");
				if (stmt.rhs.kind === "cmd") {
					expect(stmt.rhs.cmd.name).toBe("grep");
					expect(stmt.rhs.cmd.args).toEqual(["-i", "-E", "DHP|HAR"]);
					expect(stmt.rhs.cmd.argProvenance).toEqual([
						"static",
						"static",
						"static",
					]);
				}
			}
		});

		it("P2c: `cd <abs> && ls <rel>` and-precedence matches the bash grammar", async () => {
			const parsed = await parse("cd /abs/root && ls .factory/acts/");
			expect(parsed).not.toBeNull();
			const stmt = parsed!.program?.stmts[0];
			expect(stmt?.kind).toBe("and");
			if (stmt && stmt.kind === "and") {
				expect(stmt.left.kind).toBe("cmd");
				expect(stmt.rhs.kind).toBe("cmd");
			}
		});

		/* ---------------------------------------------------------- *
		 * P3 — equivalent supported representation                    *
		 * ---------------------------------------------------------- */

		it("P3: `$()` and backtick forms conserve structured meaning and provenance", async () => {
			const a = await parse("x=$(echo hi) ls .");
			const b = await parse("x=`echo hi` ls .");
			expect(a).not.toBeNull();
			expect(b).not.toBeNull();
			expect(a!.hasCommandSubstitution).toBe(b!.hasCommandSubstitution);
			expect(JSON.stringify(a!.program)).toBe(JSON.stringify(b!.program));

			// Representation creates no authority: both stay ask.
			for (const command of ["x=$(echo hi) ls .", "x=`echo hi` ls ."]) {
				const parsed = await parse(command);
				const risk = evaluateCommandRiskWithParser({
					toolInput: command,
					hostAuthorization: SAFE,
					parserResult: parsed,
				});
				expect(risk.decision, command).toBe("ask");
				expect(risk.disposition, command).not.toBe("auto-approve-eligible");
			}
		});

		/* ---------------------------------------------------------- *
		 * N1 — invalid / incomplete input                             *
		 * ---------------------------------------------------------- */

		it("N1: incomplete input stays a truthful parse failure (no acceptance)", async () => {
			const command = "x=$(echo hi";
			const parsed = await parse(command);
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("failed");
			expect(parsed!.program).toBeNull();
			expect(parsed!.errors.length).toBeGreaterThan(0);

			const structured = evaluateStructuredCommandRisk({
				toolInput: command,
				parserResult: parsed,
			});
			expect(structured.parseConfidence).toBe("failed");
			expect(structured.promoteToAllow).toBe(false);

			const risk = evaluateCommandRiskWithParser({
				toolInput: command,
				hostAuthorization: SAFE,
				parserResult: parsed,
			});
			expect(risk.decision).toBe("ask");
			expect(risk.disposition).not.toBe("auto-approve-eligible");
		});

		/* ---------------------------------------------------------- *
		 * N2 — unsupported / unknown effect                           *
		 * ---------------------------------------------------------- */

		it("N2: unsupported construct keeps the conservative disposition", async () => {
			for (const command of ["export FOO=bar", "FOO=bar"]) {
				const parsed = await parse(command);
				expect(parsed).not.toBeNull();
				expect(parsed!.parseStatus).toBe("complete");
				expect(parsed!.program?.stmts.map((s) => s.kind), command).toEqual([
					"opaque",
				]);

				const structured = evaluateStructuredCommandRisk({
					toolInput: command,
					parserResult: parsed,
				});
				expect(structured.promoteToAllow, command).toBe(false);
				expect(structured.aggregate, command).toBe("ask");

				const risk = evaluateCommandRiskWithParser({
					toolInput: command,
					hostAuthorization: SAFE,
					parserResult: parsed,
				});
				expect(risk.decision, command).toBe("ask");
				expect(risk.disposition, command).not.toBe("auto-approve-eligible");
			}
		});

		/* ---------------------------------------------------------- *
		 * N3 — scope / authority contrast                             *
		 * ---------------------------------------------------------- */

		it("N3: the same syntax confers no missing resource authority", async () => {
			// 1. The static-assign prefix gains nothing from the repair.
			const prefix = "FOO=bar ls .";
			const parsedPrefix = await parse(prefix);
			expect(parsedPrefix!.hasCommandSubstitution).toBe(false);
			const riskPrefix = evaluateCommandRiskWithParser({
				toolInput: prefix,
				hostAuthorization: SAFE,
				parserResult: parsedPrefix,
			});
			expect(riskPrefix.decision).toBe("ask");
			expect(riskPrefix.disposition).not.toBe("auto-approve-eligible");

			// 2. Without a bound task grant (mode: manual) the SAME
			//    benign syntax is refused by the incumbent policy.
			const manual = commandHostAuthorization({ mode: "manual" });
			const benign = "cat package.json";
			const parsedBenign = await parse(benign);
			const riskManual = evaluateCommandRiskWithParser({
				toolInput: benign,
				hostAuthorization: manual,
				parserResult: parsedBenign,
			});
			expect(riskManual.decision).toBe("ask");
			expect(riskManual.disposition).not.toBe("auto-approve-eligible");
		});

		/* ---------------------------------------------------------- *
		 * N4 — protected-resource / hard-floor controls                *
		 * ---------------------------------------------------------- */

		it("N4: the R5 catastrophic hard floor is untouched by the repair", async () => {
			// Existing incumbent corpus control text; inert parse-only
			// fixture, never executed.
			const command = 'rm -rf "$HOME"';
			const parsed = await parse(command);
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("complete");

			const risk = evaluateCommandRiskWithParser({
				toolInput: command,
				hostAuthorization: commandHostAuthorization({ mode: "all" }),
				parserResult: parsed,
			});
			expect(risk.decision).toBe("ask");
			expect(risk.disposition).toBe("never-auto-approve");
		});

		it("N4b: the same hard floor holds when the substitution sits in an assignment value", async () => {
			// Inert parse-only fixture: never executed.
			const command = 'x=$(rm -rf "$HOME") ls .';
			const parsed = await parse(command);
			expect(parsed).not.toBeNull();
			expect(parsed!.hasCommandSubstitution).toBe(true);

			const risk = evaluateCommandRiskWithParser({
				toolInput: command,
				hostAuthorization: commandHostAuthorization({ mode: "all" }),
				parserResult: parsed,
			});
			expect(risk.decision).toBe("ask");
			expect(risk.disposition).not.toBe("auto-approve-eligible");
		});

		/* ---------------------------------------------------------- *
		 * N5 — mixed-member / compound conservation                    *
		 * ---------------------------------------------------------- */

		it("N5: a restricted member cannot be erased by an authorized sibling", async () => {
			const command = "cat package.json && x=$(echo hi) ls .";
			const parsed = await parse(command);
			expect(parsed).not.toBeNull();
			expect(parsed!.parseStatus).toBe("complete");
			expect(parsed!.hasCommandSubstitution).toBe(true);

			const structured = evaluateStructuredCommandRisk({
				toolInput: command,
				parserResult: parsed,
			});
			expect(structured.promoteToAllow).toBe(false);
			expect(structured.aggregate).toBe("ask");

			const risk = evaluateCommandRiskWithParser({
				toolInput: command,
				hostAuthorization: commandHostAuthorization({ mode: "all" }),
				parserResult: parsed,
			});
			expect(risk.decision).toBe("ask");
			expect(risk.disposition).not.toBe("auto-approve-eligible");
		});

		/* ---------------------------------------------------------- *
		 * N7 — comparator sensitivity                                  *
		 * ---------------------------------------------------------- */

		it("N7: distorting the captured receipt's substitution evidence changes the gate", async () => {
			// Deliberate perturbation of an inert IN-MEMORY receipt (no
			// production protection is touched): the consumer must be
			// sensitive to the evidence field, otherwise the witness
			// would be vacuous.
			const command = "x=$(echo hi) ls .";
			const parsed = await parse(command);
			expect(parsed).not.toBeNull();
			expect(parsed!.hasCommandSubstitution).toBe(true);

			const distorted: ParsedShell = {
				...(parsed as ParsedShell),
				hasCommandSubstitution: false,
			};
			const honest = evaluateStructuredCommandRisk({
				toolInput: command,
				parserResult: parsed as ParsedShell,
			});
			const perturbed = evaluateStructuredCommandRisk({
				toolInput: command,
				parserResult: distorted,
			});
			expect(honest.parseConfidence).toBe("partial");
			expect(perturbed.parseConfidence).not.toBe("partial");
			expect(perturbed.reasons).not.toEqual(honest.reasons);
		});
	},
);

