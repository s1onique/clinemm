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
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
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
	expectedFiles: Record<string, number>;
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
	const expectedFiles: Record<string, number> = {};
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--expect-file" && argv[i + 1]) {
			const entry = argv[i + 1];
			const idx = entry.lastIndexOf("=");
			if (idx > 0) {
				expectedFiles[entry.slice(0, idx)] = Number(entry.slice(idx + 1));
			}
		}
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
		expectedFiles,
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

interface FileAssertionSummary {
	readonly passed: number;
	readonly failed: number;
	readonly skipped: number;
	readonly todo: number;
	readonly other: number;
	readonly total: number;
}

interface FileResultRecord {
	readonly name: string;
	readonly canonicalPath: string | null;
	readonly status: string;
	readonly assertions: FileAssertionSummary;
}

interface ParsedReporter {
	readonly ok: boolean;
	readonly reason: string | null;
	readonly total: number;
	readonly passed: number;
	readonly failed: number;
	readonly pending: number;
	readonly todo: number;
	readonly files: FileResultRecord[];
}

interface ModuleObservation {
	readonly id: string;
	readonly kinds: string[];
}

interface WitnessResult {
	readonly test: string;
	readonly canonicalTestPath: string | null;
	readonly status: number;
	readonly structured: boolean;
	readonly reporterReason: string | null;
	readonly total: number;
	readonly passed: number;
	readonly failed: number;
	readonly pending: number;
	readonly todo: number;
	readonly testFileExecuted: boolean;
	readonly fileResult: FileResultRecord | null;
	readonly executedFiles: string[];
	readonly moduleObservations: ModuleObservation[];
	readonly outputTail: string;
}

/** Resolve a reported file path to a canonical identity (symlinks/case folded). */
function canonicalize(p: string): string | null {
	try {
		return realpathSync(p);
	} catch {
		return null;
	}
}

function isFiniteNonNegInt(v: unknown): v is number {
	return typeof v === "number" && Number.isFinite(v) && Number.isInteger(v) && v >= 0;
}

/**
 * Parse and VALIDATE the installed runner's machine-readable JSON reporter
 * output (C2-W3). Rejects unavailable/malformed output, non-integer or
 * negative counters, and any inconsistency between aggregate counters and the
 * per-file assertion statuses. Skip/todo are counted separately and never
 * treated as passes.
 */
export function parseReporterJson(rawText: string): ParsedReporter {
	const bad = (reason: string): ParsedReporter => ({
		ok: false,
		reason,
		total: 0,
		passed: 0,
		failed: 0,
		pending: 0,
		todo: 0,
		files: [],
	});
	let raw: Record<string, unknown>;
	try {
		raw = JSON.parse(rawText) as Record<string, unknown>;
	} catch {
		return bad("reporter output is not valid JSON");
	}
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
		return bad("reporter output is not a JSON object");
	}
	const counters: Record<string, unknown> = {
		numTotalTests: raw.numTotalTests,
		numPassedTests: raw.numPassedTests,
		numFailedTests: raw.numFailedTests,
		numPendingTests: raw.numPendingTests,
		numTodoTests: raw.numTodoTests,
	};
	for (const [key, value] of Object.entries(counters)) {
		if (!isFiniteNonNegInt(value)) return bad(`reporter counter ${key} is not a finite non-negative integer`);
	}
	if (!Array.isArray(raw.testResults)) return bad("reporter output has no testResults array");
	const files: FileResultRecord[] = [];
	let sumPassed = 0;
	let sumFailed = 0;
	let sumPending = 0;
	let sumTodo = 0;
	for (const entry of raw.testResults) {
		if (entry === null || typeof entry !== "object") return bad("reporter testResults entry is not an object");
		const e = entry as Record<string, unknown>;
		const name = typeof e.name === "string" ? e.name : "";
		if (name === "") return bad("reporter testResults entry has no file name");
		if (!Array.isArray(e.assertionResults)) {
			return bad(`reporter file ${name} has no assertionResults array`);
		}
		let passed = 0;
		let failed = 0;
		let skipped = 0;
		let todo = 0;
		let other = 0;
		for (const a of e.assertionResults) {
			if (a === null || typeof a !== "object") return bad(`reporter file ${name} has a non-object assertion`);
			const status = String((a as Record<string, unknown>).status ?? "");
			if (status === "passed") passed += 1;
			else if (status === "failed") failed += 1;
			else if (status === "skipped" || status === "pending") skipped += 1;
			else if (status === "todo") todo += 1;
			else other += 1;
		}
		sumPassed += passed;
		sumFailed += failed;
		sumPending += skipped;
		sumTodo += todo;
		files.push({
			name,
			canonicalPath: canonicalize(name),
			status: typeof e.status === "string" ? e.status : "",
			assertions: { passed, failed, skipped, todo, other, total: e.assertionResults.length },
		});
	}
	if (sumPassed !== counters.numPassedTests) return bad("reporter passed counter disagrees with per-file assertions");
	if (sumFailed !== counters.numFailedTests) return bad("reporter failed counter disagrees with per-file assertions");
	if (sumPending !== counters.numPendingTests) return bad("reporter pending counter disagrees with per-file assertions");
	if (sumTodo !== counters.numTodoTests) return bad("reporter todo counter disagrees with per-file assertions");
	const declaredTotal = counters.numTotalTests as number;
	if (sumPassed + sumFailed + sumPending + sumTodo !== declaredTotal) {
		return bad("reporter total counter disagrees with the sum of assertion statuses");
	}
	return {
		ok: true,
		reason: null,
		total: declaredTotal,
		passed: sumPassed,
		failed: sumFailed,
		pending: sumPending,
		todo: sumTodo,
		files,
	};
}

function parseJsonReporter(file: string): ParsedReporter {
	if (!existsSync(file)) {
		return {
			ok: false,
			reason: "reporter output file missing",
			total: 0,
			passed: 0,
			failed: 0,
			pending: 0,
			todo: 0,
			files: [],
		};
	}
	try {
		return parseReporterJson(readFileSync(file, "utf8"));
	} catch {
		return {
			ok: false,
			reason: "reporter output unreadable",
			total: 0,
			passed: 0,
			failed: 0,
			pending: 0,
			todo: 0,
			files: [],
		};
	}
}

function readModuleObservations(file: string): ModuleObservation[] {
	if (!existsSync(file)) return [];
	const byId = new Map<string, Set<string>>();
	try {
		for (const line of readFileSync(file, "utf8").split("\n")) {
			const trimmed = line.trim();
			if (trimmed === "") continue;
			let rec: Record<string, unknown>;
			try {
				rec = JSON.parse(trimmed) as Record<string, unknown>;
			} catch {
				continue;
			}
			const id = typeof rec.id === "string" ? rec.id : "";
			const kind = typeof rec.kind === "string" ? rec.kind : "";
			if (id === "" || kind === "") continue;
			const set = byId.get(id) ?? new Set<string>();
			set.add(kind);
			byId.set(id, set);
		}
	} catch {
		return [];
	}
	return [...byId.entries()]
		.map(([id, kinds]) => ({ id, kinds: [...kinds].sort() }))
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function runWitness(
	repoRoot: string,
	baseDir: string,
	configPath: string,
	test: string,
	observationTargets: readonly string[],
): WitnessResult {
	const bunBin = process.execPath;
	const env = { ...process.env };
	env.PATH = `${dirname(bunBin)}:${env.PATH ?? ""}`;
	const configArg = configPath.startsWith(baseDir) ? relative(baseDir, configPath) : configPath;
	const tmp = mkdtempSync(join(tmpdir(), "afv-witness-"));
	const reportFile = join(tmp, "witness-report.json");
	const observationFile = join(tmp, "module-observations.jsonl");
	// W2: qualification-only module-consumption observation. The base route
	// config adds its observation plugin ONLY when these env vars are set.
	env.AFV_C2_MODULE_OBSERVATION_FILE = observationFile;
	env.AFV_C2_MODULE_OBSERVATION_TARGETS = JSON.stringify([...observationTargets]);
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
	const moduleObservations = readModuleObservations(observationFile);
	try {
		rmSync(tmp, { recursive: true, force: true });
	} catch {
		/* best effort */
	}
	const stdout = res.stdout ?? "";
	const tail = `${stdout}\n${res.stderr ?? ""}`.trim().split("\n").slice(-12).join("\n");
	const canonicalTestPath = canonicalize(resolve(baseDir, test));
	const executedFiles = parsed.files.map((f) => f.name);
	const fileResult =
		canonicalTestPath === null
			? null
			: (parsed.files.find((f) => f.canonicalPath === canonicalTestPath) ?? null);
	return {
		test,
		canonicalTestPath,
		status: res.status ?? 1,
		structured: parsed.ok,
		reporterReason: parsed.reason,
		total: parsed.total,
		passed: parsed.passed,
		failed: parsed.failed,
		pending: parsed.pending,
		todo: parsed.todo,
		testFileExecuted: fileResult !== null,
		fileResult,
		executedFiles,
		moduleObservations,
		outputTail: tail,
	};
}

interface RequiredIdentity {
	readonly label: string;
	readonly realPath: string;
}

interface ConsumptionVerdict {
	readonly ok: boolean;
	readonly requiredIdentities: { label: string; realPath: string; consumed: boolean; kinds: string[] }[];
	readonly observedIds: string[];
	readonly problems: string[];
}

/**
 * C2-W2: correlate the module identities ACTUALLY consumed by the witness
 * invocation (LOADED/TRANSFORMED by the module runner) with the verified
 * artifact identities. RESOLVED-only is NOT proof of consumption; an identity
 * that is merely preflight-resolved, or an observed identity that is not a
 * verified required artifact, does not qualify.
 */
export function evaluateModuleConsumption(
	required: readonly RequiredIdentity[],
	witnessResults: readonly { moduleObservations: readonly ModuleObservation[] }[],
): ConsumptionVerdict {
	const byId = new Map<string, Set<string>>();
	for (const w of witnessResults) {
		for (const obs of w.moduleObservations) {
			const set = byId.get(obs.id) ?? new Set<string>();
			for (const k of obs.kinds) set.add(k);
			byId.set(obs.id, set);
		}
	}
	const observedIds = [...byId.keys()].sort();
	const requiredReal = new Set(required.map((r) => r.realPath));
	const problems: string[] = [];
	const requiredIdentities = required.map((r) => {
		const kinds = [...(byId.get(r.realPath) ?? new Set<string>())].sort();
		const consumed = kinds.includes("LOADED") || kinds.includes("TRANSFORMED");
		if (!consumed) {
			problems.push(
				`required module identity not consumed by the witness invocation: ${r.label} (${r.realPath}) observed=${kinds.join(",") || "NOT_OBSERVED"}`,
			);
		}
		return { label: r.label, realPath: r.realPath, consumed, kinds };
	});
	for (const id of observedIds) {
		if (!requiredReal.has(id)) {
			problems.push(`observed module identity is not a verified required artifact: ${id}`);
		}
	}
	return { ok: problems.length === 0, requiredIdentities, observedIds, problems };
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
	for (const [testPath, count] of Object.entries(args.expectedFiles)) {
		if (!Number.isFinite(count) || !Number.isInteger(count) || count <= 0) {
			refuse("argument_refused", [`--expect-file count must be a finite positive integer: ${testPath}`]);
		}
		if (!args.tests.includes(testPath)) {
			refuse("argument_refused", [`--expect-file names a test that was not requested: ${testPath}`]);
		}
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

	// Required verified identities: compiled artifacts + source-direct inputs.
	const requiredIdentities: RequiredIdentity[] = [];
	const seenRequired = new Set<string>();
	for (const a of prepared.receipt.artifacts) {
		if (seenRequired.has(a.realPath)) continue;
		seenRequired.add(a.realPath);
		requiredIdentities.push({ label: a.specifier, realPath: a.realPath });
	}
	for (const f of prepared.receipt.sourceDirectFiles) {
		const real = f.realPath ?? resolve(repoRoot, f.path);
		if (seenRequired.has(real)) continue;
		seenRequired.add(real);
		requiredIdentities.push({ label: f.path, realPath: real });
	}
	const observationTargets = requiredIdentities.map((r) => r.realPath);

	// 2. Launch each witness through the same supported route config, capturing
	// qualification-only module-consumption observations (W2).
	const witnessResults: WitnessResult[] = [];
	for (const test of args.tests) {
		witnessResults.push(runWitness(repoRoot, baseDir, configPath, test, observationTargets));
	}

	// 3. Post-run revalidation against live state (F4): config, artifacts, source-direct, runner.
	const postMismatch = await reverifyReceipt(prepared.receipt, repoRoot);
	const postDigest = receiptDigest(prepared.receipt);

	const consumption = evaluateModuleConsumption(requiredIdentities, witnessResults);

	const totalPassed = witnessResults.reduce((acc, r) => acc + r.passed, 0);
	const totalFailed = witnessResults.reduce((acc, r) => acc + r.failed, 0);
	const witnessProblems: string[] = [];
	for (const r of witnessResults) {
		if (r.status !== 0) witnessProblems.push(`${r.test}: runner exit ${r.status}`);
		if (!r.structured) {
			witnessProblems.push(
				`${r.test}: no machine-readable runner result${r.reporterReason ? ` (${r.reporterReason})` : ""}`,
			);
		}
		if (!r.testFileExecuted) {
			witnessProblems.push(`${r.test}: requested witness file was not executed by canonical identity`);
		}
		if (!r.fileResult) {
			witnessProblems.push(`${r.test}: no per-file result bound to the requested witness`);
		} else {
			const fr = r.fileResult;
			if (fr.assertions.failed !== 0) {
				witnessProblems.push(`${r.test}: ${fr.assertions.failed} failing assertions in requested witness file`);
			}
			if (fr.assertions.passed <= 0) {
				witnessProblems.push(
					`${r.test}: requested witness file has no executed passing assertions (skipped=${fr.assertions.skipped}, todo=${fr.assertions.todo})`,
				);
			}
			const expected = args.expectedFiles[r.test];
			if (expected !== undefined && fr.assertions.passed !== expected) {
				witnessProblems.push(
					`${r.test}: expected exactly ${expected} passing assertions in the requested witness file, observed ${fr.assertions.passed}`,
				);
			}
		}
	}
	if (args.expectPassed !== null && totalPassed < args.expectPassed) {
		witnessProblems.push(`expected at least ${args.expectPassed} passing tests, observed ${totalPassed}`);
	}
	witnessProblems.push(...consumption.problems);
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
		expectedPassed: args.expectPassed,
		expectedFiles: args.expectedFiles,
		coveredWitnessSet: witnessResults.map((r) => ({
			test: r.test,
			canonicalTestPath: r.canonicalTestPath,
			expectedPassed: args.expectedFiles[r.test] ?? null,
			observedPassed: r.fileResult?.assertions.passed ?? 0,
			skipped: r.fileResult?.assertions.skipped ?? 0,
			todo: r.fileResult?.assertions.todo ?? 0,
		})),
		moduleConsumption: {
			ok: consumption.ok,
			requiredIdentities: consumption.requiredIdentities,
			observedIds: consumption.observedIds,
			problems: consumption.problems,
		},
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
