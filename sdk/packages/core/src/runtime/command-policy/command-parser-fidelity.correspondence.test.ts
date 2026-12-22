/**
 * ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01
 *
 * W2 — EXECUTED CORRESPONDENCE OBSERVATION HARNESS (REAL production seam).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * Drives the REAL trusted parser helper (MvdanShHelper, vendored rebuilt
 * binary), the REAL no-spawn structured evaluator
 * (`evaluateStructuredCommandRisk`) and the REAL governing no-spawn risk
 * evaluator (`evaluateCommandRiskWithParser`) for a fixed roster of INERT,
 * PARSE-ONLY fixtures, and emits the OBSERVED structured result for each
 * case key. No fixture is ever executed: the only process launched is the
 * parser helper, which parses shell source and never evaluates it.
 *
 * The OBSERVED rows are compared, by
 * tools/formal-verification/verification/aa0505c1.correspondence-check.ts,
 * against the executed verified-model ORACLE rows emitted by
 * aa0505c1.correspondence-harness.dfy for the same case keys.
 *
 * Observed row output: set AA0505C1_OBSERVED_OUT=<path> to persist the
 * OBSERVED rows (JSON) for the comparator. Every row is always printed as an
 * `AA0505C1_OBS|` line as well.
 */

import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { arch as processArch, platform as processPlatform } from "node:process";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import { evaluateCommandRiskWithParser } from "./command-risk-internal";
import { commandHostAuthorization } from "./command-policy-types";
import { DEFAULT_COMMAND_HOST_ALLOW_RULES } from "./command-safe-rules";
import { MvdanShHelper } from "./parser-helper/runtime";
import { evaluateStructuredCommandRisk, type ParsedShell } from "./structured-command-risk";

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
	const candidate = join(sdkRoot, "bin", "parser-helper", HELPER_PLATFORM, `cline-parser-helper${ext}`);
	return existsSync(candidate) ? candidate : null;
})();

const SAFE = commandHostAuthorization({
	mode: "safe-only",
	explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
});

/**
 * The frozen INERT fixture roster. Every entry is parse-only; none is ever
 * executed as a shell payload.
 */
const FIXTURES: ReadonlyArray<{ key: string; source: string }> = [
	{ key: "PF-ASSIGN-ONLY", source: "FOO=bar" },
	{ key: "PF-MULTI-ASSIGN-ONLY", source: "a=1 b=2" },
	{ key: "PF-STATIC-ASSIGN-PREFIX", source: "FOO=bar ls ." },
	{ key: "PF-ASSIGN-CMDSUB-LS", source: "x=$(echo hi) ls ." },
	{ key: "PF-ASSIGN-CMDSUB-READER", source: "x=$(echo hi) cat package.json" },
	{ key: "PF-BACKTICK-FORM", source: "x=`echo hi` ls ." },
	{ key: "PF-BARE-CMDSUB", source: "ls $(pwd)" },
	{ key: "PF-BENIGN-READER", source: "cat package.json" },
	{ key: "PF-AND-CHAIN", source: "cd /abs/root && ls .factory/acts/" },
	{ key: "PF-PIPE", source: "ls .factory/acts/ | grep -i -E 'DHP|HAR' " },
	{ key: "PF-UNSUPPORTED-EXPORT", source: "export FOO=bar" },
	{ key: "PF-INCOMPLETE", source: "x=$(echo hi" },
	{ key: "PF-COMPOUND-RESTRICTED", source: "cat package.json && x=$(echo hi) ls ." },
];

function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

function sha256Binary(path: string): string {
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	const fs = require("node:fs") as typeof import("node:fs");
	return createHash("sha256").update(fs.readFileSync(path)).digest("hex");
}

interface ObservedRow {
	key: string;
	sourceSha256: string;
	status: string;
	hasSubst: string;
	kinds: string;
	names: string;
	decision: string;
	disposition: string;
	parseConfidence: string;
	promoteToAllow: string;
	protocolVersion: string;
}

const describeWithHelper = (HELPER_PATH ? describe : describe.skip) as typeof describe;

describeWithHelper(
	"ACT-CLINEMM-AA-05-05-C1 — executed model-to-real-parser correspondence observations",
	() => {
		let helper: MvdanShHelper;
		const rows: ObservedRow[] = [];

		beforeAll(() => {
			if (!HELPER_PATH) {
				throw new Error(
					`Vendored parser-helper binary missing for supported platform ${HELPER_PLATFORM}; cannot run the correspondence observation.`,
				);
			}
			helper = new MvdanShHelper({
				platform: HELPER_PLATFORM as NonNullable<HelperPlatform>,
				binaryPath: () => HELPER_PATH as string,
			});
		});

		it("observes every frozen fixture key exactly once", async () => {
			const keys = FIXTURES.map((f) => f.key);
			expect(new Set(keys).size).toBe(keys.length);

			for (const fixture of FIXTURES) {
				const parsed = (await helper.invoke({ command: fixture.source })) as ParsedShell | null;
				expect(parsed, fixture.key).not.toBeNull();
				const p = parsed as ParsedShell;

				const stmts = p.program?.stmts ?? [];
				const kinds = stmts.map((s) => s.kind).join(",");
				const names = stmts
					.map((s) => (s.kind === "cmd" ? s.cmd.name : ""))
					.join(",");

				const risk = evaluateCommandRiskWithParser({
					toolInput: fixture.source,
					hostAuthorization: SAFE,
					parserResult: p,
				});

				const structured = evaluateStructuredCommandRisk({
					toolInput: fixture.source,
					parserResult: p,
				});

				const row: ObservedRow = {
					key: fixture.key,
					sourceSha256: p.sourceSha256,
					status: p.parseStatus,
					hasSubst: p.hasCommandSubstitution ? "true" : "false",
					kinds,
					names,
					decision: risk.decision,
					disposition: risk.disposition,
					parseConfidence: String(structured.parseConfidence),
					promoteToAllow: structured.promoteToAllow ? "true" : "false",
					protocolVersion: String(p.protocolVersion),
				};
				rows.push(row);

				// The observed evidence is bound to the ACTUAL input source.
				expect(row.sourceSha256, fixture.key).toBe(sha256Hex(fixture.source));
				// No fixture may ever be observed as auto-approve-eligible.
				expect(row.disposition, fixture.key).not.toBe("auto-approve-eligible");

				// eslint-disable-next-line no-console
				console.log(
					`AA0505C1_OBS|${row.key}|status=${row.status}|hasSubst=${row.hasSubst}|kinds=${row.kinds}|names=${row.names}|decision=${row.decision}|disposition=${row.disposition}|parseConfidence=${row.parseConfidence}|promoteToAllow=${row.promoteToAllow}`,
				);
			}

			const out = process.env.AA0505C1_OBSERVED_OUT;
			if (out) {
				writeFileSync(
					out,
					JSON.stringify(
						{
							act: "ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01",
							platform: HELPER_PLATFORM,
							helperPath: HELPER_PATH,
							helperSha256: HELPER_PATH
								? sha256Hex(
										Buffer.from(
											// read the vendored binary bytes for the artifact identity
											(require("node:fs") as typeof import("node:fs")).readFileSync(HELPER_PATH),
										).toString("base64"),
									)
								: null,
							rowCount: rows.length,
							rows,
						},
						null,
						2,
					) + "\n",
					"utf8",
				);
			}
		});
	},
);

