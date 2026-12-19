#!/usr/bin/env bun
/**
 * ACT-CLINEMM-SDK-AFV-01 — canonical SDK-qualified witness launcher.
 *
 * This is the proof gate for production-seam witnesses that consume COMPILED
 * workspace SDK packages on the VSCode Vitest host route. It enforces the
 * freshness prerequisite BEFORE any witness runs, launches the witness with the
 * SAME route config, and re-verifies the receipt AFTER the run.
 *
 * A raw `bunx vitest run ...` invocation does NOT run this prerequisite and
 * must not be presented as qualified. Use this launcher instead.
 *
 * Usage (from repo root):
 *   bun factory/scripts/run-sdk-qualified-witness.ts \
 *     --test src/sdk/__tests__/act-clinemm-haa-01-c2.<...>.host.test.ts
 *
 * Options:
 *   --config <path>        Vitest config (default apps/vscode/vitest.config.ts)
 *   --base-dir <dir>       Resolution base dir (default apps/vscode)
 *   --specifiers a,b,c     Covered @cline/* specifiers (default agents,shared,llms)
 *   --test <path>          Witness test path relative to --base-dir (repeatable)
 *   --expect-passed <n>    Require at least n passing tests (optional)
 *   --out <path>           Write the qualification receipt JSON here (optional)
 *
 * Exit codes: 0 qualification PASS; nonzero when the prerequisite refused, the
 * witness failed, or the receipt changed after the run.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
	prepareFreshSdkArtifacts,
	reverifyReceipt,
	sha256Hex,
	type FreshnessReceipt,
} from "./sdk-artifact-freshness";

interface LauncherArgs {
	config: string;
	baseDir: string;
	specifiers: string[];
	tests: string[];
	expectPassed: number | null;
	out: string | null;
}

function parseArgs(argv: string[]): LauncherArgs {
	const configIdx = argv.indexOf("--config");
	const baseIdx = argv.indexOf("--base-dir");
	const specIdx = argv.indexOf("--specifiers");
	const expectIdx = argv.indexOf("--expect-passed");
	const outIdx = argv.indexOf("--out");
	const tests: string[] = [];
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--test" && argv[i + 1]) tests.push(argv[i + 1]);
	}
	return {
		config: configIdx >= 0 ? argv[configIdx + 1] : "apps/vscode/vitest.config.ts",
		baseDir: baseIdx >= 0 ? argv[baseIdx + 1] : "apps/vscode",
		specifiers:
			specIdx >= 0
				? (argv[specIdx + 1] ?? "")
						.split(",")
						.map((s) => s.trim())
						.filter((s) => s.length > 0)
				: ["@cline/agents", "@cline/shared", "@cline/llms"],
		tests,
		expectPassed: expectIdx >= 0 ? Number(argv[expectIdx + 1]) : null,
		out: outIdx >= 0 ? argv[outIdx + 1] : null,
	};
}

function summarize(receiptForOutput: FreshnessReceipt): string {
	return JSON.stringify(
		{
			outcome: receiptForOutput.outcome,
			subjectHead: receiptForOutput.subjectHead,
			subjectTree: receiptForOutput.subjectTree,
			closureOrder: receiptForOutput.closureOrder,
			packages: receiptForOutput.packages.map((p) => ({
				name: p.name,
				inputDigest: p.inputDigest,
				distDigest: p.distDigest,
			})),
			artifacts: receiptForOutput.artifacts.map((a) => ({
				specifier: a.specifier,
				kind: a.kind,
				realPath: a.realPath,
			})),
		},
		null,
		2,
	);
}

interface WitnessResult {
	readonly test: string;
	readonly status: number;
	readonly passed: number;
	readonly failed: number;
	readonly stdoutTail: string;
}

function runWitness(baseDir: string, configPath: string, test: string): WitnessResult {
	const bunBin = process.execPath;
	const configArg = configPath.startsWith(baseDir)
		? configPath.slice(baseDir.length + 1)
		: configPath;
	const res = spawnSync(bunBin, ["x", "vitest", "run", "--config", configArg, test], {
		cwd: baseDir,
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	});
	const stdout = res.stdout ?? "";
	const passed = Number(stdout.match(/Tests\s+(\d+)\s+passed/)?.[1] ?? 0);
	const failed = Number(stdout.match(/Tests\s+.*?(\d+)\s+failed/)?.[1] ?? 0);
	const tail = stdout.trim().split("\n").slice(-14).join("\n");
	return { test, status: res.status ?? 1, passed, failed, stdoutTail: tail };
}

async function main(): Promise<void> {
	const repoRoot = process.cwd();
	const args = parseArgs(process.argv.slice(2));
	const configPath = resolve(repoRoot, args.config);
	const baseDir = resolve(repoRoot, args.baseDir);
	if (args.tests.length === 0) {
		process.stderr.write("run-sdk-qualified-witness: at least one --test is required\n");
		process.exit(2);
	}

	// 1. Freshness prerequisite (must pass before any witness runs).
	const prepared = await prepareFreshSdkArtifacts({
		repoRoot,
		configPath,
		baseDir,
		specifiers: args.specifiers,
	});
	if (!prepared.ok) {
		process.stdout.write(
			`${JSON.stringify(
				{
					stage: "prerequisite_refused",
					outcome: prepared.outcome,
					correctiveAction: prepared.correctiveAction,
					receipt: summarize(prepared.receipt),
				},
				null,
				2,
			)}\n`,
		);
		process.stderr.write(
			`SDK freshness prerequisite REFUSED qualification (outcome=${prepared.outcome}). Witness was NOT launched.\n`,
		);
		process.exit(prepared.exitCode === 0 ? 1 : prepared.exitCode);
	}

	// Capture the receipt hash so we can prove it is bound to this invocation.
	const receiptDigest = sha256Hex(summarize(prepared.receipt));

	// 2. Launch each witness with the same route config.
	const witnessResults: WitnessResult[] = [];
	for (const test of args.tests) {
		witnessResults.push(runWitness(baseDir, configPath, test));
	}

	// 3. Re-verify the receipt against live state AFTER the run (AFV-07).
	const postMismatch = await reverifyReceipt(prepared.receipt, repoRoot);

	const totalPassed = witnessResults.reduce((acc, r) => acc + r.passed, 0);
	const totalFailed = witnessResults.reduce((acc, r) => acc + r.failed, 0);
	const witnessesOk =
		witnessResults.every((r) => r.status === 0) &&
		totalFailed === 0 &&
		(args.expectPassed === null || totalPassed >= args.expectPassed);

	const qualified = witnessesOk && postMismatch === null;
	const qualification: Record<string, unknown> = {
		stage: "qualification",
		qualified,
		outcome: postMismatch === null ? prepared.outcome : "INPUT_CHANGED",
		receiptDigest,
		prerequisiteDurationMs: prepared.receipt.durationMs,
		buildLog: prepared.receipt.buildLog,
		config: args.config,
		specifiers: args.specifiers,
		witnesses: witnessResults,
		totalPassed,
		totalFailed,
		postRunReverificationMismatch: postMismatch,
		receipt: summarize(prepared.receipt),
		packages: prepared.receipt.packages.map((p) => ({
			name: p.name,
			inputDigest: p.inputDigest,
			distDigest: p.distDigest,
			inputFiles: p.inputFiles.length,
			distFiles: p.distFiles.length,
		})),
	};
	const serialized = `${JSON.stringify(qualification, null, 2)}\n`;
	process.stdout.write(serialized);
	if (args.out) writeFileSync(args.out, serialized, "utf8");
	process.exit(qualified ? 0 : 1);
}

if (import.meta.main) {
	await main();
}
