#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VTK-CQ-06-C2 — bounded READ-ONLY hosted runner admission probe.
 *
 * It answers ONE operational question: can the ADMITTED hosted runner run the
 * canonical compiled-artifact route's EFFECTIVE ENVIRONMENT preflight and a
 * bounded real disposable clean build + production-loader correspondence probe
 * without mutating canonical outputs?
 *
 * It is NOT a qualification campaign: it emits no descriptor, no acceptance, no
 * receipt and NO repository write. Writes happen only inside a disposable
 * temporary directory and the requested `--out` report file.
 *
 * Usage:
 *   bun tools/formal-verification/status/ci-runner-admission.ts --out <report.json>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	lstatSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_PINNED_NODE_MAJOR } from "./registrations.ts";
import { preflightCanonicalEnvironment } from "./selective-requalify.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const ELM_PROJECT = "apps/vscode/elm/task-work-ledger";
const ELM_BIN_REL = "apps/vscode/elm/completion-authority/vendor/elm";
const BOOTSTRAP_SCRIPT = "tools/formal-verification/status/ci-runner-bootstrap.sh";
const ADMISSION_SCHEMA = "cq06c2-runner-admission-v1";

function sha256Hex(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

function run(
	cmd: string,
	args: readonly string[],
	opts: { cwd?: string; timeout?: number } = {},
): { exit: number | null; stdout: string; stderr: string } {
	const r = spawnSync(cmd, [...args], {
		cwd: opts.cwd ?? ROOT,
		encoding: "utf8",
		timeout: opts.timeout ?? 900_000,
		maxBuffer: 1024 * 1024 * 1024,
	});
	return { exit: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function gitText(args: readonly string[]): string {
	const r = run("git", args);
	return r.exit === 0 ? r.stdout.trim() : "";
}

/** Deterministic recursive digest of a tree WITHOUT following symlinks. */
function hashTree(root: string): string {
	const lines: string[] = [];
	const walk = (rel: string): void => {
		const abs = rel.length === 0 ? root : join(root, rel);
		const st = lstatSync(abs);
		if (st.isSymbolicLink()) {
			lines.push(`L ${rel} -> ${realpathSync(abs)}`);
			return;
		}
		if (st.isDirectory()) {
			lines.push(`D ${rel}`);
			for (const child of readdirSync(abs).sort()) {
				walk(rel.length === 0 ? child : `${rel}/${child}`);
			}
			return;
		}
		lines.push(`F ${rel} ${sha256Hex(readFileSync(abs))}`);
	};
	if (!existsSync(root)) return "ABSENT";
	walk("");
	return `sha256:${sha256Hex(lines.join("\n"))}`;
}

/** Observe the EFFECTIVE toolchain the canonical preflight consumes. */
function observeToolchain(): Record<string, unknown> {
	const elmPath = join(ROOT, ELM_BIN_REL);
	const elmVersion = existsSync(elmPath) ? run(elmPath, ["--version"]).stdout.trim() : null;
	const elmSha256 = existsSync(elmPath) ? sha256Hex(readFileSync(elmPath)) : null;
	const dafnyWhich = run("which", ["dafny"]).stdout.trim();
	let dafnyVersion: string | null = null;
	let solverPath: string | null = null;
	let solverVersion: string | null = null;
	if (dafnyWhich.length > 0) {
		const dv = run(dafnyWhich, ["--version"]);
		dafnyVersion = dv.exit === 0 ? dv.stdout.trim() : null;
		const resolved = run("readlink", ["-f", dafnyWhich]).stdout.trim() || dafnyWhich;
		if (existsSync(resolved)) {
			const wrapper = readFileSync(resolved, "utf8");
			const m = /\/nix\/store\/[A-Za-z0-9._+-]*z3[A-Za-z0-9._+-]*\/bin/.exec(wrapper);
			if (m !== null) {
				const z3 = join(m[0], "z3");
				if (existsSync(z3)) {
					solverPath = z3;
					const mm = /Z3 version (\d+\.\d+\.\d+)/.exec(run(z3, ["--version"]).stdout);
					if (mm !== null) solverVersion = mm[1];
				}
			}
		}
	}
	return {
		elm: { path: ELM_BIN_REL, version: elmVersion, sha256: elmSha256 },
		dafny: { which: dafnyWhich.length > 0 ? dafnyWhich : null, version: dafnyVersion },
		solver: { path: solverPath, version: solverVersion },
		node: { version: run("node", ["--version"]).stdout.trim() || null },
		bun: { version: run("bun", ["--version"]).stdout.trim() || null },
		npm: { version: run("npm", ["--version"]).stdout.trim() || null },
	};
}

interface DisposableBuild {
	readonly ok: boolean;
	readonly dir: string;
	readonly exit: number | null;
	readonly artifactPath: string | null;
	readonly sha256: string | null;
	readonly sizeBytes: number | null;
	readonly metadataSha256: string | null;
	readonly buildInputDigest: string | null;
	readonly compilerIdentity: string | null;
	readonly detail: string | null;
}

/** Bounded real clean build from the EXACT committed subject in a disposable dir. */
function disposableCleanBuild(): DisposableBuild {
	const dir = mkdtempSync(join(tmpdir(), "cq06c2-admission-build-"));
	const archive = spawnSync(
		"git",
		[
			"archive",
			"--format=tar",
			"HEAD",
			"--",
			ELM_PROJECT,
			"apps/vscode/elm/completion-authority/vendor",
			"scripts/elm_toolchain.sh",
		],
		{ cwd: ROOT, maxBuffer: 1024 * 1024 * 1024 },
	);
	if (archive.status !== 0 || archive.stdout === null) {
		return {
			ok: false,
			dir,
			exit: null,
			artifactPath: null,
			sha256: null,
			sizeBytes: null,
			metadataSha256: null,
			buildInputDigest: null,
			compilerIdentity: null,
			detail: "git archive of the committed subject failed",
		};
	}
	const extract = spawnSync("tar", ["-x", "-C", dir], { input: archive.stdout as Buffer });
	if (extract.status !== 0) {
		return {
			ok: false,
			dir,
			exit: null,
			artifactPath: null,
			sha256: null,
			sizeBytes: null,
			metadataSha256: null,
			buildInputDigest: null,
			compilerIdentity: null,
			detail: "disposable tar extract failed",
		};
	}
	const build = run("bash", [join(ELM_PROJECT, "scripts/build-elm.sh")], { cwd: dir });
	const artifactPath = join(dir, ELM_PROJECT, "vendor/task-work-ledger.js");
	const metadataPath = `${artifactPath}.build.json`;
	if (build.exit !== 0 || !existsSync(artifactPath) || !existsSync(metadataPath)) {
		return {
			ok: false,
			dir,
			exit: build.exit,
			artifactPath: null,
			sha256: null,
			sizeBytes: null,
			metadataSha256: null,
			buildInputDigest: null,
			compilerIdentity: null,
			detail: `disposable clean build refused: ${build.stderr.trim().slice(-400)}`,
		};
	}
	const bytes = readFileSync(artifactPath);
	const metadataText = readFileSync(metadataPath, "utf8");
	let metadata: Record<string, unknown> = {};
	try {
		metadata = JSON.parse(metadataText) as Record<string, unknown>;
	} catch {
		metadata = {};
	}
	const str = (key: string): string | null => (typeof metadata[key] === "string" ? (metadata[key] as string) : null);
	return {
		ok: true,
		dir,
		exit: build.exit,
		artifactPath,
		sha256: sha256Hex(bytes),
		sizeBytes: bytes.length,
		metadataSha256: sha256Hex(metadataText),
		buildInputDigest: str("buildInputDigest"),
		compilerIdentity: str("compilerIdentity"),
		detail: null,
	};
}

interface LoaderObservation {
	readonly exit: number | null;
	readonly admitted: boolean;
	readonly kernelMethodCount: number;
	readonly kernelMethods: readonly string[];
	readonly refusedTampered: boolean;
	readonly sha256: string | null;
	readonly sizeBytes: number | null;
	readonly detail: string | null;
}

/** Drive the REAL integrity-gated production loader on the exact built bytes. */
function loaderProbe(artifactPath: string): LoaderObservation {
	const bridgePath = join(ROOT, "apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts");
	const script = `const { createHash } = await import("node:crypto");
const { readFileSync, writeFileSync } = await import("node:fs");
const { loadTaskWorkLedgerKernel } = await import(${JSON.stringify(bridgePath)});
const kernelPath = ${JSON.stringify(artifactPath)};
const bytes = readFileSync(kernelPath);
const digest = createHash("sha256").update(bytes).digest("hex");
const kernel = loadTaskWorkLedgerKernel(kernelPath);
const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(kernel)).filter((n) => n !== "constructor");
const refusalPath = kernelPath + ".tampered.js";
const tampered = Buffer.from(bytes);
tampered[tampered.length - 1] = tampered[tampered.length - 1] ^ 0xff;
writeFileSync(refusalPath, tampered);
let refused = false;
try { loadTaskWorkLedgerKernel(refusalPath); } catch { refused = true; }
console.log(JSON.stringify({ sizeBytes: bytes.length, sha256: digest, admitted: typeof kernel === "object" && kernel !== null, kernelMethodCount: methods.length, kernelMethods: methods, refusedTampered: refused }));`;
	const r = run("bun", ["-e", script], { cwd: ROOT, timeout: 300_000 });
	const line = r.stdout
		.trim()
		.split("\n")
		.filter((l) => l.trim().startsWith("{"))
		.pop();
	if (r.exit !== 0 || line === undefined) {
		return {
			exit: r.exit,
			admitted: false,
			kernelMethodCount: 0,
			kernelMethods: [],
			refusedTampered: false,
			sha256: null,
			sizeBytes: null,
			detail: `production loader probe failed: ${r.stderr.trim().slice(-400)}`,
		};
	}
	const o = JSON.parse(line) as {
		sizeBytes: number;
		sha256: string;
		admitted: boolean;
		kernelMethodCount: number;
		kernelMethods: string[];
		refusedTampered: boolean;
	};
	return {
		exit: r.exit,
		admitted: o.admitted,
		kernelMethodCount: o.kernelMethodCount,
		kernelMethods: o.kernelMethods,
		refusedTampered: o.refusedTampered,
		sha256: o.sha256,
		sizeBytes: o.sizeBytes,
		detail: null,
	};
}

function parseOutPath(argv: readonly string[]): string | null {
	const i = argv.indexOf("--out");
	if (i >= 0 && i + 1 < argv.length) return argv[i + 1] as string;
	return null;
}

function env(key: string): string | null {
	const v = process.env[key];
	return typeof v === "string" && v.length > 0 ? v : null;
}

const reasons: string[] = [];
const head = gitText(["rev-parse", "HEAD"]);
const tree = gitText(["rev-parse", "HEAD^{tree}"]);
if (!/^[0-9a-f]{40}$/.test(head)) reasons.push("SUBJECT_HEAD_UNRESOLVED");
if (!/^[0-9a-f]{40}$/.test(tree)) reasons.push("SUBJECT_TREE_UNRESOLVED");
if (gitText(["rev-parse", "--is-shallow-repository"]) !== "false") reasons.push("SHALLOW_HISTORY_INCOMPLETE");

const platform = run("uname", ["-s", "-m"]).stdout.trim();
if (platform !== "Darwin arm64") reasons.push(`RUNNER_PLATFORM_NOT_ADMITTED:${platform}`);

const toolchain = observeToolchain();
const nodeVersion = (toolchain.node as { version: string | null }).version;
const nodeMajor = nodeVersion !== null ? nodeVersion.replace(/^v/, "").split(".")[0] : null;
if (nodeMajor !== GATE_PINNED_NODE_MAJOR) {
	reasons.push(`NODE_MAJOR_NOT_PINNED:${String(nodeMajor)}!=${GATE_PINNED_NODE_MAJOR}`);
}

const preflight = preflightCanonicalEnvironment(ROOT);
if (!preflight.ok) {
	for (const r of preflight.reasons) reasons.push(`PREFLIGHT:${r.code}${r.detail !== undefined ? `:${r.detail}` : ""}`);
}

const canonicalVendor = join(ROOT, ELM_PROJECT, "vendor");
const canonicalNodeModules = join(ROOT, "apps/vscode/node_modules");
const vendorBefore = hashTree(canonicalVendor);
const nodeModulesBefore = hashTree(canonicalNodeModules);

const build = disposableCleanBuild();
if (!build.ok) reasons.push(`DISPOSABLE_BUILD:${build.detail ?? "failed"}`);
let loader: LoaderObservation = {
	exit: null,
	admitted: false,
	kernelMethodCount: 0,
	kernelMethods: [],
	refusedTampered: false,
	sha256: null,
	sizeBytes: null,
	detail: "not executed",
};
if (build.ok && build.artifactPath !== null) {
	loader = loaderProbe(build.artifactPath);
	if (!loader.admitted) reasons.push("LOADER_NOT_ADMITTED");
	if (loader.kernelMethodCount <= 0) reasons.push("LOADER_NO_KERNEL_METHODS");
	if (!loader.refusedTampered) reasons.push("LOADER_DID_NOT_REFUSE_TAMPERED");
	if (loader.sha256 !== build.sha256) reasons.push("LOADER_BYTES_DIFFER_FROM_BUILD");
	if (loader.sizeBytes !== build.sizeBytes) reasons.push("LOADER_SIZE_DIFFERS_FROM_BUILD");
}

const vendorAfter = hashTree(canonicalVendor);
const nodeModulesAfter = hashTree(canonicalNodeModules);
const conserved = vendorBefore === vendorAfter && nodeModulesBefore === nodeModulesAfter;
if (!conserved) reasons.push("CANONICAL_OUTPUT_MUTATED_DURING_PROBE");

if (build.ok) rmSync(build.dir, { recursive: true, force: true });

const bootstrapPath = join(ROOT, BOOTSTRAP_SCRIPT);
const admission = {
	schema: ADMISSION_SCHEMA,
	readOnly: true,
	subject: { head, tree },
	runner: {
		platform,
		runnerOs: env("RUNNER_OS"),
		runnerArch: env("RUNNER_ARCH"),
		runnerName: env("RUNNER_NAME"),
		imageOs: env("ImageOS"),
		imageVersion: env("ImageVersion"),
		macos: {
			productVersion: run("sw_vers", ["-productVersion"]).stdout.trim() || null,
			buildVersion: run("sw_vers", ["-buildVersion"]).stdout.trim() || null,
		},
		github: {
			eventName: env("GITHUB_EVENT_NAME"),
			ref: env("GITHUB_REF"),
			runId: env("GITHUB_RUN_ID"),
			runAttempt: env("GITHUB_RUN_ATTEMPT"),
			sha: env("GITHUB_SHA"),
			workflow: env("GITHUB_WORKFLOW"),
		},
	},
	setupIdentity: {
		bootstrapScript: BOOTSTRAP_SCRIPT,
		bootstrapScriptSha256: existsSync(bootstrapPath) ? sha256Hex(readFileSync(bootstrapPath, "utf8")) : null,
		devShell: "tools/formal-verification/flake.nix+flake.lock",
		flakeLockSha256: existsSync(join(ROOT, "tools/formal-verification/flake.lock"))
			? sha256Hex(readFileSync(join(ROOT, "tools/formal-verification/flake.lock"), "utf8"))
			: null,
		bunLockSha256: existsSync(join(ROOT, "bun.lock"))
			? sha256Hex(readFileSync(join(ROOT, "bun.lock"), "utf8"))
			: null,
		formalVerificationLockSha256: existsSync(join(ROOT, "tools/formal-verification/package-lock.json"))
			? sha256Hex(readFileSync(join(ROOT, "tools/formal-verification/package-lock.json"), "utf8"))
			: null,
		elmHome: process.env.ELM_HOME ?? null,
	},
	preflight: { ok: preflight.ok, selectedEnvironment: preflight.selectedEnvironment, reasons: preflight.reasons },
	effectiveToolchain: toolchain,
	disposableCleanBuild: {
		ok: build.ok,
		exit: build.exit,
		artifactSha256: build.sha256,
		artifactByteSize: build.sizeBytes,
		metadataSha256: build.metadataSha256,
		buildInputDigest: build.buildInputDigest,
		compilerIdentity: build.compilerIdentity,
		detail: build.detail,
	},
	loaderCorrespondence: loader,
	canonicalConservation: {
		vendorBefore,
		vendorAfter,
		nodeModulesBefore,
		nodeModulesAfter,
		conserved,
	},
	admitted: reasons.length === 0,
	reasons,
} as const;

const text = `${JSON.stringify(admission, null, 2)}\n`;
const outPath = parseOutPath(process.argv.slice(2));
if (outPath !== null) {
	// Synchronous write: the report must be on disk BEFORE the process exits
	// with the admission verdict (an async stream would be lost on exit).
	writeFileSync(outPath, text, "utf8");
} else {
	process.stdout.write(text);
}
process.exit(admission.admitted ? 0 : 1);
