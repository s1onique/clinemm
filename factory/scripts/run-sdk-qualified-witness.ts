#!/usr/bin/env bun
/**
 * ACT-CLINEMM-SDK-AFV-01 / -C1 — canonical SDK-qualified witness launcher.
 *
 * Proof gate for production-seam witnesses that consume COMPILED workspace SDK
 * packages on the ONE gate-owned supported route (SUPPORTED_ROUTE_PROFILE).
 *
 * The route profile — config, base dir and required specifier coverage — is
 * owned by `sdk-artifact-freshness.ts`, not by caller arguments. A raw
 * `bun x vitest run` remains ordinary developer execution and is NOT a
 * qualified result; this launcher is the only thing that can report
 * `qualified: true` for the supported route.
 *
 * Usage (from repo root):
 *   bun factory/scripts/run-sdk-qualified-witness.ts --test <rel-to-apps/vscode> [--expect-passed N]
 *   bun factory/scripts/run-sdk-qualified-witness.ts --diagnostic-only
 *
 * Options:
 *   --profile <name>      must equal the gate-owned profile (default: it)
 *   --test <path>         witness test path relative to the base dir (repeatable)
 *   --expect-passed <n>   require at least n passing tests (finite, positive)
 *   --out <path>          write the qualification JSON here
 *   --diagnostic-only     resolve/report the route WITHOUT claiming qualification
 *
 * Exit codes: 0 qualified PASS; 1 witness/receipt failure; 2 refusal (route or
 * arguments); 3 prerequisite refused.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import {
	SUPPORTED_ROUTE_PROFILE,
	prepareFreshSdkArtifacts,
	receiptDigest,
	reverifyReceipt,
} from "./sdk-artifact-freshness";

interface LauncherArgs {
	profile: string;
	tests: string[];
	expectPassed: number | null;
	out: string | null;
	diagnosticOnly: boolean;
	overrides: string[];
}

function valueOf(argv: string[], flag: string): string | null {
	const i = argv.indexOf(flag);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
}

function parseArgs(argv: string[]): LauncherArgs {
	const tests: string[] = [];
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--test" && argv[i + 1]) tests.push(argv[i + 1]);
	}
	const overrides: string[] = [];
	for (const flag of ["--config", "--base-dir", "--specifiers"]) {
		if (argv.includes(flag)) overrides.push(flag);
	}
	const rawExpect = valueOf(argv, "--expect-passed");
	const parsedExpect = rawExpect === null ? null : Number(rawExpect);
	return {
		profile: valueOf(argv, "--profile") ?? SUPPORTED_ROUTE_PROFILE.name,
		tests,
		expectPassed: parsedExpect,
		out: valueOf(argv, "--out"),
		diagnosticOnly: argv.includes("--diagnostic-only"),
		overrides,
	};
}

function emit(payload: Record<string, unknown>): void {
	process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function refuse(stage: string, reasons: string[]): never {
	emit({ stage, qualified: false, reasons });
	process.stderr.write(`run-sdk-qualified-witness: ${stage}: ${reasons.join("; ")}\n`);
	process.exit(2);
}

interface WitnessResult {
	readonly test: string;
	readonly status: number;
	readonly structured: boolean;
	readonly total: number;
	readonly passed: number;
	readonly failed: number;
	readonly pending: number;
	readonly executedFiles: string[];
	readonly testFileExecuted: boolean;
	readonly outputTail: string;
}

interface ParsedReporter {
	ok: boolean;
	total: number;
	passed: number;
	failed: number;
	pending: number;
	files: string[];
}

/** Parse the installed runner's machine-readable JSON reporter output. */
function parseJsonReporter(file: string): ParsedReporter | null {
	if (!existsSync(file)) return null;
	try {
		const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
		const files = Array.isArray(raw.testResults)
			? (raw.testResults as { name?: string }[]).map((r) => String(r.name ?? ""))
			: [];
		return {
			ok: true,
			total: Number(raw.numTotalTests ?? 0),
			passed: Number(raw.numPassedTests ?? 0),
			failed: Number(raw.numFailedTests ?? 0),
			pending: Number(raw.numPendingTests ?? 0),
			files,
		};
	} catch {
		return null;
	}
}

function runWitness(repoRoot: string, baseDir: string, configPath: string, test: string): WitnessResult {
	const bunBin = process.execPath;
	const env = { ...process.env };
	env.PATH = `${dirname(bunBin)}:${env.PATH ?? ""}`;
	const configArg = configPath.startsWith(baseDir) ? relative(baseDir, configPath) : configPath;
	const tmp = mkdtempSync(join(tmpdir(), "afv-witness-"));
	const reportFile = join(tmp, "witness-report.json");
	const res = spawnSync(
		bunBin,
		[
			"x",
			"vitest",
			"run",
			"--config",
			configArg,
			"--reporter=json",
			`--outputFile=${reportFile}`,
			test,
		],
		{ cwd: baseDir, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	);
	const parsed = parseJsonReporter(reportFile);
	try {
		rmSync(tmp, { recursive: true, force: true });
	} catch {
		/* best effort */
	}
	const stdout = res.stdout ?? "";
	const tail = `${stdout}\n${res.stderr ?? ""}`.trim().split("\n").slice(-12).join("\n");
	const target = resolve(baseDir, test);
	const executedFiles = parsed?.files ?? [];
	const testFileExecuted = executedFiles.some((f) => {
		const norm = f.split("\\").join("/");
		return norm === target.split("\\").join("/") || norm.endsWith(`/${test}`);
	});
	return {
		test,
		status: res.status ?? 1,
		structured: parsed?.ok === true,
		total: parsed?.total ?? 0,
		passed: parsed?.passed ?? 0,
		failed: parsed?.failed ?? 0,
		pending: parsed?.pending ?? 0,
		executedFiles,
		testFileExecuted,
		outputTail: tail,
	};
}

async function main(): Promise<void> {
	const repoRoot = process.cwd();
	const args = parseArgs(process.argv.slice(2));

	// --- ROUTE AUTHORITY (F3/R02): the gate owns the route; caller cannot narrow it.
	const profile = SUPPORTED_ROUTE_PROFILE;
	if (args.profile !== profile.name) {
		refuse("route_refused", [
			`unsupported route profile '${args.profile}'; the only supported profile is '${profile.name}'`,
		]);
	}
	if (args.overrides.length > 0) {
		refuse("route_refused", [
			`caller route overrides are not accepted on the supported route: ${args.overrides.join(", ")}`,
		]);
	}
	const configPath = resolve(repoRoot, profile.config);
	const baseDir = resolve(repoRoot, profile.baseDir);
	if (!existsSync(configPath)) refuse("route_refused", [`supported route config missing: ${profile.config}`]);
	if (!existsSync(baseDir)) refuse("route_refused", [`supported route base dir missing: ${profile.baseDir}`]);

	// --- diagnostic-only: report route resolution WITHOUT claiming qualification.
	if (args.diagnosticOnly) {
		const prepared = await prepareFreshSdkArtifacts({
			repoRoot,
			configPath,
			baseDir,
			specifiers: [...profile.requiredSpecifiers],
			routeProfile: profile,
		});
		emit({
			stage: "diagnostic_only",
			qualified: false,
			diagnosticOnly: true,
			note: "diagnostic-only invocation explicitly does not qualify any witness",
			profile: profile.name,
			outcome: prepared.outcome,
			diagnostics: prepared.receipt.diagnostics,
			artifacts: prepared.receipt.artifacts.map((a) => ({
				specifier: a.specifier,
				kind: a.kind,
				realPath: a.realPath,
			})),
			runnerObservations: prepared.receipt.runnerObservations,
		});
		process.exit(0);
	}

	if (args.tests.length === 0) {
		process.stderr.write("run-sdk-qualified-witness: at least one --test is required\n");
		process.exit(2);
	}
	if (args.expectPassed !== null && (!Number.isFinite(args.expectPassed) || args.expectPassed <= 0)) {
		refuse("argument_refused", ["--expect-passed must be a finite positive number"]);
	}
	// Witness paths must stay inside the supported base dir and exist.
	for (const t of args.tests) {
		const abs = resolve(baseDir, t);
		const rel = relative(baseDir, abs);
		if (isAbsolute(t) || rel.startsWith("..") || rel === "" || !existsSync(abs)) {
			refuse("argument_refused", [`witness test not inside the supported base dir or missing: ${t}`]);
		}
	}

	// 1. Freshness prerequisite on the gate-owned profile (must pass before any witness).
	const prepared = await prepareFreshSdkArtifacts({
		repoRoot,
		configPath,
		baseDir,
		specifiers: [...profile.requiredSpecifiers],
		routeProfile: profile,
	});
	if (!prepared.ok) {
		emit({
			stage: "prerequisite_refused",
			qualified: false,
			outcome: prepared.outcome,
			profile: profile.name,
			correctiveAction: prepared.correctiveAction,
			diagnostics: prepared.receipt.diagnostics,
			receipt: prepared.receipt,
			receiptDigest: receiptDigest(prepared.receipt),
		});
		process.stderr.write(
			`SDK freshness prerequisite REFUSED qualification (outcome=${prepared.outcome}). Witness was NOT launched.\n`,
		);
		process.exit(3);
	}

	// Complete-receipt digest: binds the ENTIRE receipt, not a summary.
	const preDigest = receiptDigest(prepared.receipt);

	// 2. Launch each witness through the same supported route config.
	const witnessResults: WitnessResult[] = [];
	for (const test of args.tests) {
		witnessResults.push(runWitness(repoRoot, baseDir, configPath, test));
	}

	// 3. Post-run revalidation against live state (F4): config, artifacts, source-direct, runner.
	const postMismatch = await reverifyReceipt(prepared.receipt, repoRoot);
	const postDigest = receiptDigest(prepared.receipt);

	const totalPassed = witnessResults.reduce((acc, r) => acc + r.passed, 0);
	const totalFailed = witnessResults.reduce((acc, r) => acc + r.failed, 0);
	const witnessProblems: string[] = [];
	for (const r of witnessResults) {
		if (r.status !== 0) witnessProblems.push(`${r.test}: runner exit ${r.status}`);
		if (!r.structured) witnessProblems.push(`${r.test}: no machine-readable runner result`);
		if (!r.testFileExecuted) witnessProblems.push(`${r.test}: requested test file was not executed`);
		if (r.failed !== 0) witnessProblems.push(`${r.test}: ${r.failed} failing tests`);
		if (r.passed <= 0) witnessProblems.push(`${r.test}: no passing tests observed`);
	}
	if (args.expectPassed !== null && totalPassed < args.expectPassed) {
		witnessProblems.push(`expected at least ${args.expectPassed} passing tests, observed ${totalPassed}`);
	}
	const witnessesOk = witnessProblems.length === 0;
	const qualified = witnessesOk && postMismatch === null && preDigest === postDigest;

	const qualification: Record<string, unknown> = {
		stage: "qualification",
		qualified,
		profile: profile.name,
		outcome: postMismatch === null ? prepared.outcome : "INPUT_CHANGED",
		receiptDigest: preDigest,
		postRunReceiptDigest: postDigest,
		prerequisiteDurationMs: prepared.receipt.durationMs,
		buildLog: prepared.receipt.buildLog,
		generation: prepared.receipt.generation,
		config: profile.config,
		configDigest: prepared.receipt.configDigest,
		specifiers: prepared.receipt.requestedSpecifiers,
		subjectHead: prepared.receipt.subjectHead,
		subjectTree: prepared.receipt.subjectTree,
		runnerIdentity: prepared.receipt.runnerIdentity,
		witnesses: witnessResults,
		witnessProblems,
		totalPassed,
		totalFailed,
		postRunReverificationMismatch: postMismatch,
		receipt: prepared.receipt,
	};
	const serialized = `${JSON.stringify(qualification, null, 2)}\n`;
	process.stdout.write(serialized);
	if (args.out) writeFileSync(args.out, serialized, "utf8");
	process.exit(qualified ? 0 : 1);
}

if (import.meta.main) {
	await main();
}
