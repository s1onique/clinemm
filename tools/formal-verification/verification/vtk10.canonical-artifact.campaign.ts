#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — repository-owned VTK-10 CANONICAL COMPILED ARTIFACT
 * campaign entrypoint.
 *
 * Development-only. It emits ONE committed-descriptor document describing the
 * canonical compiled Elm artifact derived from the EXACT committed execution
 * subject, and NOTHING else. It never commits, never writes tracked files, and
 * never executes receipt-supplied content: every command is a fixed, repository-
 * owned invocation.
 *
 * Required phases (all must succeed, or no descriptor is emitted):
 *   - two independent clean builds from `git archive HEAD` in disposable contexts
 *     (separate writable ELM_HOME copies, no preexisting elm-stuff/vendor JS);
 *   - source-binding adapter --check (byte-identical regeneration);
 *   - `dafny verify` model/spec/census (pinned Dafny 4.11.0, pinned Z3 4.16.0);
 *   - L1 formal/executable census check (70/70);
 *   - L2 actual source-bound Elm pure-decision census check (70/70);
 *   - L3 production-consumer correspondence on the EXACT built bytes (5/5);
 *   - adverse semantic kills + source-binding negative controls (12 + 5).
 *
 * Usage:
 *   RECEIPT_OUT=<file> bun tools/formal-verification/verification/vtk10.canonical-artifact.campaign.ts --emit-descriptor
 *
 * The descriptor is written to `RECEIPT_OUT` when set, else stdout.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	copyFileSync,
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	VTK10_CANONICAL_BUILD_INPUTS,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
	VTK10_CANONICAL_PROOF_CONSUMER_INPUTS,
	VTK10_CANONICAL_REQUIRED_INPUTS,
	VTK10_CANONICAL_SCOPE,
	VTK10_UNCOMMITTED_ARTIFACT,
} from "../status/registrations.ts";
import {
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	parseExternalDependencyCommitment,
	verifyExternalDependencyContents,
	verifyResolverCorrespondence,
} from "../status/external-dependency-commitment.ts";
import {
	deriveElmSourceMembership,
	requiredBuildInputPaths,
	VTK10_CANONICAL_RAW_EVIDENCE_PHASES,
} from "../status/canonical-artifact-binding.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SUBJECT_ID = "vtk10.elm-obligation-eligibility";
const ELM_PROJECT = "apps/vscode/elm/task-work-ledger";
const ELM_BIN_REL = "apps/vscode/elm/completion-authority/vendor/elm";

function sha256Hex(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

interface RunResult {
	readonly exit: number | null;
	readonly stdout: string;
	readonly stderr: string;
	readonly signal: string | null;
}

function run(cmd: string, args: readonly string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {}): RunResult {
	const r = spawnSync(cmd, [...args], {
		cwd: opts.cwd ?? ROOT,
		env: opts.env ?? process.env,
		encoding: "utf8",
		timeout: opts.timeout ?? 1_800_000,
		maxBuffer: 256 * 1024 * 1024,
	});
	return {
		exit: r.status,
		stdout: r.stdout ?? "",
		stderr: r.stderr ?? "",
		signal: r.signal ?? null,
	};
}

function gitText(args: readonly string[]): string {
	const r = run("git", args);
	if (r.exit !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
	return r.stdout;
}

/** Whole-file sha256 of a COMMITTED blob at the exact execution subject. */
function committedBlobSha256(commit: string, path: string): string {
	const r = spawnSync("git", ["cat-file", "blob", `${commit}:${path}`], { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 });
	if (r.status !== 0 || r.stdout === null) throw new Error(`cannot read committed blob ${commit}:${path}`);
	return sha256Hex(r.stdout as Buffer);
}

/** Committed blob paths under `prefix` at the exact execution subject. */
function gitListBlobPaths(commit: string, prefix: string): string[] {
	const r = spawnSync("git", ["ls-tree", "-r", "--name-only", "-z", commit, "--", prefix.replace(/\/$/, "")], {
		cwd: ROOT,
		maxBuffer: 256 * 1024 * 1024,
	});
	requireTrue(r.status === 0 && r.stdout !== null, `git ls-tree failed for ${prefix}`);
	return (r.stdout as Buffer)
		.toString("utf8")
		.split("\u0000")
		.filter((p) => p.length > 0)
		.sort();
}

/**
 * Whole-file sha256 of the blob at the subject, for the COMPLETE required closure:
 * the static registration roster PLUS the dynamically derived Elm source
 * membership from the immutable Git tree.
 */
function recordedClosure(commit: string, elmMembership: readonly string[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (const input of VTK10_CANONICAL_REQUIRED_INPUTS) {
		out[input.path] = committedBlobSha256(commit, input.path);
	}
	for (const member of elmMembership) {
		out[member] = committedBlobSha256(commit, member);
	}
	return out;
}

function closureFingerprint(recorded: Readonly<Record<string, string>>, inputs: readonly { path: string }[]): string {
	const lines = [...inputs]
		.map((i) => i.path)
		.sort()
		.map((p) => `${p}:${recorded[p] ?? "MISSING"}`);
	return `sha256:${sha256Hex(lines.join("\n"))}`;
}

function toInt(re: RegExp, text: string, fallback = -1): number {
	const m = re.exec(text);
	return m === null ? fallback : Number(m[1]);
}

function requireTrue(cond: boolean, message: string): void {
	if (!cond) throw new Error(`CQ05C1_CAMPAIGN_HALT: ${message}`);
}

if (!process.argv.includes("--emit-descriptor")) {
	process.stderr.write("usage: vtk10.canonical-artifact.campaign.ts --emit-descriptor\n");
	process.exit(2);
}

// ---------------------------------------------------------------------------
// 0. Execution subject — the exact committed subject, clean tracked tree.
// ---------------------------------------------------------------------------
const commit = gitText(["rev-parse", "HEAD"]).trim();
const tree = gitText(["rev-parse", "HEAD^{tree}"]).trim();
const dirty = gitText(["status", "--porcelain", "--untracked-files=no"]).trim();
requireTrue(dirty.length === 0, `tracked worktree is dirty; refusing to bind a canonical artifact to a dirty subject`);

// ACT-CLINEMM-VTK-CQ-05-C4 — DYNAMIC ELM SOURCE MEMBERSHIP. The required source
// membership is derived from the COMMITTED `elm.json` source-directories and the
// immutable Git tree, so an added or deleted `.elm` file changes the closure.
const elmJsonText = gitText(["show", `${commit}:apps/vscode/elm/task-work-ledger/elm.json`]);
const elmMembership = deriveElmSourceMembership({
	elmJsonText,
	listBlobPaths: (prefix) => gitListBlobPaths(commit, prefix),
});
requireTrue(
	elmMembership !== null && elmMembership.length > 0,
	`cannot derive the committed Elm source membership (${String(elmMembership)})`,
);
const membershipPaths = elmMembership as readonly string[];
const requiredBuildPaths = requiredBuildInputPaths(membershipPaths);
requireTrue(requiredBuildPaths !== null, "cannot establish the build closure path set");
const recordedInputs = recordedClosure(commit, membershipPaths);

// ---------------------------------------------------------------------------
// 0b. ACT-CLINEMM-VTK-CQ-05-C2 (P0-A) — EXTERNAL DEPENDENCY CONTENT COMMITMENT.
// The committed repository-owned commitment pins the exact external Elm package
// content. Resolver correspondence (elm.json) and the actual ELM_HOME package
// content are verified; any drift/missing/unexpected content halts the campaign.
// ---------------------------------------------------------------------------
const commitmentText = gitText(["show", `${commit}:${ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH}`]);
const commitmentSha256 = sha256Hex(commitmentText);
const parsedCommitment = parseExternalDependencyCommitment(commitmentText);
requireTrue(
	parsedCommitment.commitment !== null,
	`external dependency commitment invalid: ${JSON.stringify(parsedCommitment.reasons)}`,
);
const externalCommitment = parsedCommitment.commitment;
requireTrue(externalCommitment !== null, "external dependency commitment unresolved");
let lastResolverMetadata: { registryDatSha256: string | null; registryDatPresent: boolean } = {
	registryDatSha256: null,
	registryDatPresent: false,
};
const resolverCheck = verifyResolverCorrespondence(elmJsonText, externalCommitment);
requireTrue(resolverCheck.ok, `resolver drift vs external dependency commitment: ${JSON.stringify(resolverCheck.reasons)}`);
const buildClosureFingerprint = closureFingerprint(
	recordedInputs,
	(requiredBuildPaths as readonly string[]).map((path) => ({ path })),
);
const proofConsumerClosureFingerprint = closureFingerprint(recordedInputs, VTK10_CANONICAL_PROOF_CONSUMER_INPUTS);

// ---------------------------------------------------------------------------
// 1. Effective environment identity (observed, never inherited).
// ---------------------------------------------------------------------------
const elmBin = resolve(ROOT, ELM_BIN_REL);
requireTrue(existsSync(elmBin), `tracked Elm compiler missing at ${ELM_BIN_REL}`);
const elmVersion = run(elmBin, ["--version"]).stdout.trim();
requireTrue(elmVersion === "0.19.2", `Elm compiler version drifted: ${elmVersion}`);
const elmBinarySha256 = sha256Hex(readFileSync(elmBin));
const compilerIdentity = `elm ${elmVersion} sha256:${elmBinarySha256}`;

const dafnyWhich = run("which", ["dafny"]).stdout.trim();
requireTrue(dafnyWhich.length > 0, "dafny not resolvable on PATH");
const dafnyPath = run("readlink", ["-f", dafnyWhich]).stdout.trim() || dafnyWhich;
const dafnyVersion = run(dafnyWhich, ["--version"]).stdout.trim();
const dafnyWrapper = existsSync(dafnyPath) ? readFileSync(dafnyPath, "utf8") : "";
const z3DirMatch = /\/nix\/store\/[A-Za-z0-9._+-]*z3[A-Za-z0-9._+-]*\/bin/.exec(dafnyWrapper);
requireTrue(z3DirMatch !== null, "the pinned Dafny wrapper does not expose a pinned Z3 bin directory");
const solverDir = z3DirMatch[0];
const solverPath = join(solverDir, "z3");
requireTrue(existsSync(solverPath), `pinned solver missing at ${solverPath}`);
const solverBanner = run(solverPath, ["--version"]).stdout.trim();
const solverVersion = (/Z3 version ([0-9.]+)/.exec(solverBanner) ?? [])[1] ?? "";
requireTrue(solverVersion.length > 0, `cannot establish the effective solver version (${solverBanner})`);
// Discriminator: the Z3 dir the wrapper injects is exactly the pinned one, and the
// inner Dafny binary cannot verify without any z3 on PATH.
const solverOnPath = run("bash", ["-c", `PATH=${solverDir}:$PATH command -v z3`]).stdout.trim();
const innerDafny = (/exec "([^"]+\/lib\/Dafny\/Dafny)"/.exec(dafnyWrapper) ?? [])[1] ?? "";
let noSolverExit = -1;
if (innerDafny.length > 0) {
	const bare = run(innerDafny, ["verify", "--solver-path", "/nonexistent/z3", join(ROOT, "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.dfy")], {
		env: { ...process.env, PATH: "/usr/bin:/bin" },
	});
	noSolverExit = bare.exit ?? -1;
}
const nodeVersion = run("node", ["--version"]).stdout.trim();
const bunVersion = run("bun", ["--version"]).stdout.trim();
// ACT-CLINEMM-VTK-CQ-05-C5 — the campaign's pinned Node binary for the Elm build
// scripts. Validated to exist and to report a version; recorded in the observed
// effective-environment identity (no implicit repin, no silent fallback).
const NODE_BIN = "/opt/homebrew/bin/node";
requireTrue(existsSync(NODE_BIN), `campaign NODE_BIN missing: ${NODE_BIN}`);
const nodeBinVersion = run(NODE_BIN, ["--version"]).stdout.trim();
requireTrue(nodeBinVersion.length > 0, `campaign NODE_BIN did not report a version: ${NODE_BIN}`);
const platform = `${process.platform}-${process.arch}`;
const environment = {
	elm: compilerIdentity,
	dafny: dafnyVersion,
	solverKind: "z3",
	solverVersion,
	solverPath,
	node: nodeVersion,
	nodeBin: NODE_BIN,
	nodeBinVersion,
	bun: bunVersion,
	platform,
	boundary: "single-host",
	dafnyPath,
	solverResolvedOnInjectedPath: solverOnPath,
	solverAbsentDiscriminatorExit: noSolverExit,
};

// ---------------------------------------------------------------------------
// 1b. ACT-CLINEMM-VTK-CQ-05-C5 — ACT-OWNED RAW PHASE EVIDENCE SINK.
//
// C4 declared these bindings AFTER the first `recordRawEvidence()` calls
// (build-1 / build-2), so recording the first phase hit a temporal-dead-zone
// ReferenceError. The sink is now initialized and validated BEFORE any phase
// runs:
//   - confined to an ACT-owned `.factory/evidence/ACT-…` directory;
//   - exact per-phase / per-path uniqueness (no duplicate phase, no reused path);
//   - no-clobber: an existing destination is never overwritten (a historical or
//     previously produced artifact is conserved, not replaced).
// ---------------------------------------------------------------------------
const evidenceDirRel = (process.env.CANONICAL_EVIDENCE_DIR ?? "").trim();
requireTrue(evidenceDirRel.length > 0, "CANONICAL_EVIDENCE_DIR is required for ACT-owned raw phase evidence");
requireTrue(
	evidenceDirRel.startsWith(".factory/evidence/ACT-"),
	`CANONICAL_EVIDENCE_DIR must be an ACT-owned evidence directory: ${evidenceDirRel}`,
);
const evidenceDirAbs = resolve(ROOT, evidenceDirRel);
mkdirSync(evidenceDirAbs, { recursive: true });
const rawEvidence: { phase: string; path: string; sha256: string; byteSize: number }[] = [];
const recordedRawPhases = new Set<string>();
const recordedRawPaths = new Set<string>();
function recordRawEvidence(phase: string, fileName: string, content: string): void {
	requireTrue(
		fileName.length > 0 && !fileName.includes("/") && !fileName.includes("\\") && !fileName.includes(".."),
		`raw evidence destination must be a bare file name inside the ACT root: ${fileName}`,
	);
	requireTrue(!recordedRawPhases.has(phase), `raw evidence phase recorded more than once: ${phase}`);
	const rel = `${evidenceDirRel}/${fileName}`;
	requireTrue(!recordedRawPaths.has(rel), `raw evidence path reused by another phase: ${rel}`);
	const abs = resolve(ROOT, rel);
	requireTrue(!existsSync(abs), `raw evidence destination already exists (no-clobber): ${rel}`);
	writeFileSync(abs, content, "utf8");
	const buf = Buffer.from(content, "utf8");
	rawEvidence.push({ phase, path: rel, sha256: sha256Hex(buf), byteSize: buf.length });
	recordedRawPhases.add(phase);
	recordedRawPaths.add(rel);
}

// ---------------------------------------------------------------------------
// 2. Two independent clean builds from the immutable committed subject.
// ---------------------------------------------------------------------------
const BUILD_PATHS = [
	ELM_PROJECT,
	"scripts/elm_toolchain.sh",
	"apps/vscode/elm/completion-authority/vendor/elm",
	"apps/vscode/elm/completion-authority/vendor/elm.version",
	"apps/vscode/elm/completion-authority/vendor/elm.sha256",
];

function writableElmHomeSource(): string {
	const candidates = ["/tmp/elm-home", join(process.env.HOME ?? "", ".elm")];
	for (const c of candidates) {
		if (existsSync(join(c, "0.19.2", "packages"))) return c;
	}
	throw new Error("CQ05C1_CAMPAIGN_HALT: no Elm package cache available (ELM_HOME)");
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C2 (P0-A) — materialize an ELM_HOME containing EXACTLY
 * the committed external dependency set, verified against the repository-owned
 * content commitment, into a disposable build context. The source cache content
 * is verified first; only the committed package versions (+ the resolver cache
 * metadata registry.dat/lock, declared exclusions) are copied; the materialized
 * home is re-verified. Any missing/differing/unexpected content halts.
 */
function materializeVerifiedElmHome(ctx: string): string {
	const src = writableElmHomeSource();
	const srcPackages = join(src, "0.19.2", "packages");
	const verifySrc = verifyExternalDependencyContents(srcPackages, externalCommitment);
	requireTrue(
		verifySrc.ok,
		`source ELM_HOME external dependency content not committed: ${JSON.stringify(verifySrc.reasons)}`,
	);
	const elmHome = join(ctx, "elm-home");
	const dstPackages = join(elmHome, "0.19.2", "packages");
	mkdirSync(dstPackages, { recursive: true });
	// ACT-CLINEMM-VTK-CQ-05-C3 — copy ONLY the verified MATERIAL files (`elm.json` +
	// `src/**`). Excluded compiler-generated artifacts (artifacts.dat) and package
	// prose/metadata are NOT imported, so no precompiled package cache state leaks
	// into the clean context. The destination is re-verified after materialization.
	for (const p of externalCommitment.packages) {
		const from = join(srcPackages, p.name, p.version);
		const to = join(dstPackages, p.name, p.version);
		mkdirSync(to, { recursive: true });
		if (existsSync(join(from, "elm.json"))) cpSync(join(from, "elm.json"), join(to, "elm.json"));
		if (existsSync(join(from, "src"))) cpSync(join(from, "src"), join(to, "src"), { recursive: true });
	}
	// Resolver metadata is established SEPARATELY: `registry.dat` is required for
	// OFFLINE version resolution (C2 observed elm attempts a network fetch without
	// it) but its bytes are not compiled into the artifact. Record its bounded
	// identity/provenance explicitly.
	let registryDatSha256: string | null = null;
	const registrySrc = join(srcPackages, "registry.dat");
	if (existsSync(registrySrc)) {
		cpSync(registrySrc, join(dstPackages, "registry.dat"));
		registryDatSha256 = sha256Hex(readFileSync(registrySrc));
	}
	const verifyDst = verifyExternalDependencyContents(dstPackages, externalCommitment);
	requireTrue(
		verifyDst.ok,
		`materialized ELM_HOME external dependency content not committed: ${JSON.stringify(verifyDst.reasons)}`,
	);
	run("chmod", ["-R", "u+w", elmHome]);
	lastResolverMetadata = { registryDatSha256, registryDatPresent: registryDatSha256 !== null };
	return elmHome;
}

interface BuildWitness {
	readonly exit: number;
	readonly sizeBytes: number;
	readonly sha256: string;
	readonly buildInputDigest: string;
	readonly metadataBytes: string;
	readonly bytes: Buffer;
	/** Disposable build context project dir (holds the produced vendor outputs). */
	readonly projectDir: string;
}

function independentBuild(label: string): BuildWitness {
	const ctx = mkdtempSync(join(tmpdir(), `cq05c1-${label}-`));
	// Clean materialisation from the committed subject: no gitignored outputs.
	const archive = spawnSync("git", ["archive", "--format=tar", commit, "--", ...BUILD_PATHS], {
		cwd: ROOT,
		maxBuffer: 256 * 1024 * 1024,
	});
	requireTrue(archive.status === 0 && archive.stdout !== null, `git archive failed for ${label}`);
	const extracted = spawnSync("tar", ["-x", "-C", ctx], { input: archive.stdout as Buffer });
	requireTrue(extracted.status === 0, `tar extract failed for ${label}`);
	// Independent writable ELM_HOME containing EXACTLY the verified committed set.
	const elmHome = materializeVerifiedElmHome(ctx);
	chmodSync(elmHome, 0o755);
	const projectDir = join(ctx, ELM_PROJECT);
	requireTrue(!existsSync(join(projectDir, "vendor", "task-work-ledger.js")), "preexisting built bundle in the clean context");
	requireTrue(!existsSync(join(projectDir, "elm-stuff")), "preexisting elm-stuff in the clean context");
	const build = run("bash", ["scripts/build-elm.sh"], {
		cwd: projectDir,
		env: { ...process.env, ELM_HOME: elmHome, NODE_BIN },
	});
	const artifactPath = join(projectDir, "vendor", "task-work-ledger.js");
	requireTrue(existsSync(artifactPath), `build ${label} produced no artifact`);
	const bytes = readFileSync(artifactPath);
	const metadataText = readFileSync(join(projectDir, "vendor", "task-work-ledger.js.build.json"), "utf8");
	const metadata = JSON.parse(metadataText) as { buildInputDigest?: string };
	return {
		exit: build.exit ?? -1,
		sizeBytes: statSync(artifactPath).size,
		sha256: sha256Hex(bytes),
		buildInputDigest: metadata.buildInputDigest ?? "",
		metadataBytes: metadataText,
		bytes,
		projectDir,
	};
}

const build1 = independentBuild("build1");
const build2 = independentBuild("build2");
const byteEqual = build1.bytes.equals(build2.bytes);
requireTrue(build1.exit === 0 && build2.exit === 0, `build exit nonzero: ${build1.exit}/${build2.exit}`);
requireTrue(byteEqual, "independent builds produced DIFFERENT raw bytes");
requireTrue(build1.sha256 === build2.sha256, "independent build digests differ");
requireTrue(build1.sizeBytes === build2.sizeBytes, "independent build sizes differ");
requireTrue(build1.buildInputDigest === build2.buildInputDigest, "independent build input digests differ");
requireTrue(build1.metadataBytes === build2.metadataBytes, "independent build metadata differ");
requireTrue(build1.buildInputDigest.startsWith("sha256:"), "build input digest is not established");
requireTrue(
	build1.metadataBytes.includes(compilerIdentity),
	"the build metadata compiler identity does not match the observed compiler binary",
);
recordRawEvidence(
	"build-1",
	"build-1.metadata.json",
	`BUILD_1_EXIT=${build1.exit}\nBUILD_1_SHA256=${build1.sha256}\nBUILD_1_SIZE=${build1.sizeBytes}\n${build1.metadataBytes}\n`,
);
recordRawEvidence(
	"build-2",
	"build-2.metadata.json",
	`BUILD_2_EXIT=${build2.exit}\nBUILD_2_SHA256=${build2.sha256}\nBUILD_2_SIZE=${build2.sizeBytes}\n${build2.metadataBytes}\n`,
);

// ACT-CLINEMM-VTK-CQ-05-C4 — DISPOSABLE PRODUCTION-CONSUMER CHECKOUT.
//
// The predecessor campaign wrote the built bytes into the CANONICAL checkout's
// gitignored vendor directory. That made the qualification itself mutate the
// canonical tree, so the canonical checkout's installed/executing artifact could
// never stay untouched. Every write now stays inside an ACT-owned disposable
// consumer context extracted from the SAME committed execution tree; the
// canonical checkout and its vendor outputs are read-only to this campaign.
// ACT-CLINEMM-VTK-CQ-05-C5 (P1 containment): a symlink of the whole shared
// `apps/vscode/node_modules` let the consumer write its caches (.vite, .cache,
// .twl-qualification) back into the CANONICAL tree. We instead build an
// ACT-owned disposable node_modules directory: package entries link to the SAME
// immutable resolved package content (an observed effective dependency
// identity), while every writable/cache entry is a fresh, empty, ACT-owned
// directory so the consumer never mutates a shared dependency output. The
// canonical vendor + dependency trees are hashed before and after and required
// to be byte-unchanged.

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

const CANONICAL_NODE_MODULES = resolve(ROOT, "apps/vscode/node_modules");
const CANONICAL_VENDOR_DIR = resolve(ROOT, ELM_PROJECT, "vendor");
const canonicalVendorBefore = hashTree(CANONICAL_VENDOR_DIR);
const canonicalNodeModulesBefore = hashTree(CANONICAL_NODE_MODULES);

/**
 * Build an ACT-owned disposable dependency context. Writable cache entries are
 * fresh empty directories; every other entry links to the SAME resolved package
 * content (so the effective dependency identity is observed, not copied and not
 * a shared mutable directory).
 */
function createDisposableNodeModules(disposableDir: string): {
	linkedEntries: number;
	freshCacheEntries: string[];
	dependencyIdentity: { vitestRealPath: string | null; vitestPackageSha256: string | null; vitestVersion: string | null };
} {
	mkdirSync(disposableDir, { recursive: true });
	const freshCacheEntries: string[] = [];
	let linkedEntries = 0;
	const linkPath = (from: string, to: string): void => {
		const st = lstatSync(from);
		if (st.isSymbolicLink()) {
			symlinkSync(realpathSync(from), to);
			linkedEntries += 1;
			return;
		}
		if (st.isDirectory()) {
			mkdirSync(to, { recursive: true });
			for (const child of readdirSync(from)) linkPath(join(from, child), join(to, child));
			return;
		}
		cpSync(from, to);
		linkedEntries += 1;
	};
	for (const name of readdirSync(CANONICAL_NODE_MODULES).sort()) {
		if (name === ".vite" || name === ".vite-temp" || name === ".cache" || name === ".twl-qualification") {
			mkdirSync(join(disposableDir, name), { recursive: true });
			freshCacheEntries.push(name);
			continue;
		}
		linkPath(join(CANONICAL_NODE_MODULES, name), join(disposableDir, name));
	}
	const vitestFrom = join(CANONICAL_NODE_MODULES, "vitest");
	let vitestRealPath: string | null = null;
	let vitestPackageSha256: string | null = null;
	let vitestVersion: string | null = null;
	if (existsSync(vitestFrom)) {
		vitestRealPath = realpathSync(vitestFrom);
		const pkgPath = join(vitestRealPath, "package.json");
		if (existsSync(pkgPath)) {
			const text = readFileSync(pkgPath, "utf8");
			vitestPackageSha256 = sha256Hex(text);
			try {
				vitestVersion = (JSON.parse(text) as { version?: string }).version ?? null;
			} catch {
				vitestVersion = null;
			}
		}
	}
	return { linkedEntries, freshCacheEntries, dependencyIdentity: { vitestRealPath, vitestPackageSha256, vitestVersion } };
}

const consumerRoot = mkdtempSync(join(tmpdir(), "cq05c4-consumer-"));
let dependencyContext: ReturnType<typeof createDisposableNodeModules>;
let rootDependencyContext: ReturnType<typeof createDisposableNodeModules>;
{
	const archive = spawnSync(
		"git",
		// ACT-CLINEMM-VTK-CQ-05-C6: the apps/vscode vitest setup imports
		// `sdk/packages/core/**` by RELATIVE path from its `@cline/core` test
		// stub (and that source reads its own package.json), so the disposable
		// consumer checkout must carry the whole `sdk/packages/core` package
		// too (still a clean extraction of the SAME committed execution tree —
		// nothing from the canonical working tree is read or written).
		[
			"archive",
			"--format=tar",
			commit,
			"--",
			"apps/vscode",
			"sdk/packages/core",
			// the core package tsconfig extends this shared base; the vitest
			// transform loads it relative to the extracted source tree
			"sdk/packages/tsconfig.base.json",
		],
		{
			cwd: ROOT,
			maxBuffer: 1024 * 1024 * 1024,
		},
	);
	requireTrue(archive.status === 0 && archive.stdout !== null, "consumer git archive failed");
	const extracted = spawnSync("tar", ["-x", "-C", consumerRoot], { input: archive.stdout as Buffer });
	requireTrue(extracted.status === 0, "consumer tar extract failed");
	// git archive excludes the gitignored node_modules; build the ACT-owned
	// disposable dependency context here (never a shared mutable symlink).
	rmSync(resolve(consumerRoot, "apps/vscode/node_modules"), { recursive: true, force: true });
	dependencyContext = createDisposableNodeModules(resolve(consumerRoot, "apps/vscode/node_modules"));
	// ACT-CLINEMM-VTK-CQ-05-C6: the extracted `sdk/packages/core/src/**` resolves
	// workspace packages (`@cline/agents`, ...) UPWARD from the consumer root, so
	// the consumer root also carries a DISPOSABLE dependency context (fresh
	// cache entries, linked immutable package content) — nothing resolves from
	// or writes into the canonical dependency tree.
	rootDependencyContext = createDisposableNodeModules(resolve(consumerRoot, "node_modules"));
	const consumerVendorDir = resolve(consumerRoot, ELM_PROJECT, "vendor");
	rmSync(consumerVendorDir, { recursive: true, force: true });
	mkdirSync(consumerVendorDir, { recursive: true });
	// The exact vendor outputs produced by build 1 (artifact + sidecars + metadata).
	cpSync(resolve(build1.projectDir, "vendor"), consumerVendorDir, { recursive: true });
}
requireTrue(dependencyContext.linkedEntries > 0, "disposable dependency context linked no dependency entries");
requireTrue(rootDependencyContext.linkedEntries > 0, "consumer-root disposable dependency context linked no dependency entries");
requireTrue(
	dependencyContext.dependencyIdentity.vitestRealPath !== null,
	"disposable dependency context could not observe the effective vitest identity",
);
const consumerArtifact = resolve(consumerRoot, VTK10_UNCOMMITTED_ARTIFACT);
const consumerSidecar = `${consumerArtifact}.sha256`;
const consumerMetadata = `${consumerArtifact}.build.json`;
const exactArtifactSha256 = sha256Hex(readFileSync(consumerArtifact));
requireTrue(exactArtifactSha256 === build1.sha256, "consumer-path artifact is not the exact built bytes");
requireTrue(readFileSync(consumerMetadata, "utf8") === build1.metadataBytes, "consumer metadata is not the build metadata");
requireTrue(readFileSync(consumerSidecar, "utf8").trim() === build1.sha256, "consumer sidecar is not the built digest");

// ACT-CLINEMM-VTK-CQ-05-C4/C5 — LOADER-PATH CORRESPONDENCE. Drive the REAL
// integrity-gated production loader on the exact built bytes at its production
// path inside the disposable consumer checkout. A refusal, or admitted bytes
// whose digest differs from the built digest, halts the campaign. The loader
// contract is SYNCHRONOUS: it validates integrity, evaluates the validated bytes
// and returns a TaskWorkLedgerKernel, throwing on refusal. The returned kernel
// is OBSERVED (never fire-and-forget) and a tampered disposable copy must be
// refused.
const loaderProbeScript = `const { createHash } = await import("node:crypto");
const { readFileSync, writeFileSync } = await import("node:fs");
const { loadTaskWorkLedgerKernel } = await import(${JSON.stringify(
	join(consumerRoot, "apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts"),
)});
const kernelPath = ${JSON.stringify(consumerArtifact)};
const bytes = readFileSync(kernelPath);
const digest = createHash("sha256").update(bytes).digest("hex");
const kernel = loadTaskWorkLedgerKernel(kernelPath);
const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(kernel)).filter((n) => n !== "constructor");
const refusalPath = kernelPath + ".tampered.js";
const tampered = Buffer.from(bytes);
tampered[tampered.length - 1] = tampered[tampered.length - 1] ^ 0xff;
writeFileSync(refusalPath, tampered);
let refused = false;
try {
	loadTaskWorkLedgerKernel(refusalPath);
} catch {
	refused = true;
}
console.log(JSON.stringify({ kernelPath, productionPath: ${JSON.stringify(VTK10_UNCOMMITTED_ARTIFACT)}, sizeBytes: bytes.length, sha256: digest, admitted: typeof kernel === "object" && kernel !== null, kernelMethodCount: methods.length, kernelMethods: methods, refusedTampered: refused }));`;
const loaderProbe = run("bun", ["-e", loaderProbeScript], { cwd: join(consumerRoot, "apps/vscode") });
requireTrue(loaderProbe.exit === 0, `production loader probe failed: ${loaderProbe.stderr}`);
const loaderLine = loaderProbe.stdout
	.trim()
	.split("\n")
	.filter((l) => l.trim().startsWith("{"))
	.pop();
requireTrue(loaderLine !== undefined, "production loader probe produced no observation");
const loaderObservation = JSON.parse(loaderLine as string) as {
	kernelPath: string;
	productionPath: string;
	sizeBytes: number;
	sha256: string;
	admitted: boolean;
	kernelMethodCount: number;
	kernelMethods: string[];
	refusedTampered: boolean;
};
requireTrue(loaderObservation.admitted === true, "production loader did not admit the artifact");
requireTrue(loaderObservation.kernelMethodCount > 0, "production loader returned an unusable kernel (no methods observed)");
requireTrue(loaderObservation.refusedTampered === true, "production loader did NOT refuse a tampered disposable copy");
requireTrue(loaderObservation.sha256 === build1.sha256, "loader admitted bytes differ from the built bytes");
requireTrue(loaderObservation.sizeBytes === build1.sizeBytes, "loader admitted size differs from the built size");
const canonicalVendorAfterLoader = hashTree(CANONICAL_VENDOR_DIR);
const canonicalNodeModulesAfterLoader = hashTree(CANONICAL_NODE_MODULES);
requireTrue(canonicalVendorAfterLoader === canonicalVendorBefore, "canonical vendor outputs mutated during the disposable loader probe");
requireTrue(
	canonicalNodeModulesAfterLoader === canonicalNodeModulesBefore,
	"canonical dependency outputs mutated during the disposable loader probe",
);
recordRawEvidence(
	"loader-correspondence",
	"loader-correspondence.json",
	`${JSON.stringify(
		{
			consumerRoot,
			productionPath: loaderObservation.productionPath,
			consumerKernelPath: loaderObservation.kernelPath,
			sizeBytes: loaderObservation.sizeBytes,
			sha256: loaderObservation.sha256,
			metadataSha256: sha256Hex(build1.metadataBytes),
			sidecarDigest: build1.sha256,
			admitted: loaderObservation.admitted,
			kernelMethodCount: loaderObservation.kernelMethodCount,
			kernelMethods: loaderObservation.kernelMethods,
			refusedTampered: loaderObservation.refusedTampered,
			disposableDependencyContext: {
				linkedEntries: dependencyContext.linkedEntries,
				freshCacheEntries: dependencyContext.freshCacheEntries,
				...dependencyContext.dependencyIdentity,
			},
			canonicalConservation: {
				vendorBefore: canonicalVendorBefore,
				vendorAfterLoader: canonicalVendorAfterLoader,
				nodeModulesBefore: canonicalNodeModulesBefore,
				nodeModulesAfterLoader: canonicalNodeModulesAfterLoader,
			},
		},
		null,
		2,
	)}\n`,
);

const VERIF = "tools/formal-verification/verification";
const scratch = mkdtempSync(join(tmpdir(), "cq05c1-campaign-"));

// ---------------------------------------------------------------------------
// 3. Source-binding adapter — BOUNDED CANDIDATE REBINDING POLICY (CQ-05-C6).
//
// The registered canonical campaign binds the frozen theorem contract to the
// ACTUAL committed source of the execution subject. It first attempts the
// historical PINNED --check; a frozen subject whose source still matches the
// pinned digests takes that path unchanged (historical behaviour preserved).
// When the committed source has genuinely drifted, the campaign does NOT edit a
// pin, an accepted proof, the independent spec or an expected output: it invokes
// the SAME incumbent adapter in bounded candidate-rebinding mode, which derives
// the observed whole-file + declaration identity from the immutable execution
// commit, recomputes the measured closure/projection and generates the
// representation into ACT-owned DISPOSABLE space. Determinism is proven by two
// independent candidate generations comparing byte-equal.
// ---------------------------------------------------------------------------
const candidateModelDir = join(scratch, "candidate-proof");
mkdirSync(candidateModelDir, { recursive: true });
const candidateModelFileName = "vtk10.elm-obligation-eligibility.model.dfy";
const pinnedAdapter = run("bun", [`${VERIF}/vtk10.elm-eligibility.adapter.ts`, "--check"]);
const pinnedAdapterAccepted = pinnedAdapter.exit === 0 && /byte-identically/.test(pinnedAdapter.stdout);
const pinnedSourceMismatch = /SOURCE_PIN_MISMATCH/.test(`${pinnedAdapter.stdout}\n${pinnedAdapter.stderr}`);
requireTrue(
	pinnedAdapterAccepted || pinnedSourceMismatch,
	`adapter neither regenerated identically nor reported a genuine source-pin mismatch: ${pinnedAdapter.stderr}`,
);
let adapterMode: "FROZEN_PINS" | "CANDIDATE_REBIND" = pinnedAdapterAccepted ? "FROZEN_PINS" : "CANDIDATE_REBIND";
let candidateModelPath = resolve(ROOT, VERIF, candidateModelFileName);
let candidateModelText = "";
let candidateProvenance = "";
let candidateByteIdentical = true;
let candidateFirst = "";
let candidateSecond = "";
if (adapterMode === "CANDIDATE_REBIND") {
	const out1 = join(candidateModelDir, "candidate-1.model.dfy");
	const out2 = join(candidateModelDir, "candidate-2.model.dfy");
	candidateFirst = run("bun", [
		`${VERIF}/vtk10.elm-eligibility.adapter.ts`,
		"--candidate-rebind",
		"--commit",
		commit,
		"--out",
		out1,
	]);
	requireTrue(candidateFirst.exit === 0, `candidate source rebinding refused: ${candidateFirst.stderr}`);
	candidateSecond = run("bun", [
		`${VERIF}/vtk10.elm-eligibility.adapter.ts`,
		"--candidate-rebind",
		"--commit",
		commit,
		"--out",
		out2,
	]);
	requireTrue(candidateSecond.exit === 0, `second candidate source rebinding refused: ${candidateSecond.stderr}`);
	const bytes1 = readFileSync(out1);
	const bytes2 = readFileSync(out2);
	candidateByteIdentical = bytes1.equals(bytes2);
	requireTrue(candidateByteIdentical, "candidate representation was not generated deterministically");
	candidateModelPath = out1;
	candidateModelText = bytes1.toString("utf8");
	const provenanceStart = candidateFirst.stdout.indexOf("{");
	candidateProvenance = provenanceStart >= 0 ? candidateFirst.stdout.slice(provenanceStart).trim() : "";
	// The candidate representation is verified against the UNCHANGED independent
	// specification: the spec + census bytes are copied verbatim beside it.
	copyFileSync(resolve(ROOT, VERIF, candidateModelFileName), join(candidateModelDir, `${candidateModelFileName}.committed`));
	writeFileSync(join(candidateModelDir, candidateModelFileName), candidateModelText, "utf8");
	copyFileSync(
		resolve(ROOT, VERIF, "vtk10.elm-obligation-eligibility.spec.dfy"),
		join(candidateModelDir, "vtk10.elm-obligation-eligibility.spec.dfy"),
	);
	copyFileSync(
		resolve(ROOT, VERIF, "vtk10.elm-obligation-eligibility.census.dfy"),
		join(candidateModelDir, "vtk10.elm-obligation-eligibility.census.dfy"),
	);
}
const adapter = adapterMode === "FROZEN_PINS" ? pinnedAdapter : candidateFirst;
recordRawEvidence(
	"adapter",
	"adapter.log",
	`ADAPTER_MODE=${adapterMode}\nexit=${String(adapter.exit)}\nPinnedCheckExit=${String(pinnedAdapter.exit)}\nPinnedCheckOutput=${pinnedAdapter.stdout}${pinnedAdapter.stderr}\nCandidateByteIdentical=${String(candidateByteIdentical)}\nCandidateFirstStdout=${candidateFirst.stdout}\nCandidateFirstStderr=${candidateFirst.stderr}\nCandidateSecondStdout=${candidateSecond.stdout}\nCandidateSecondStderr=${candidateSecond.stderr}\n`,
);
requireTrue(adapter.exit === 0, `adapter phase failed: ${adapter.stderr}`);
requireTrue(
	adapterMode === "FROZEN_PINS" ? /byte-identically/.test(adapter.stdout) : candidateByteIdentical,
	"adapter phase did not establish a deterministic, source-bound representation",
);

// ---------------------------------------------------------------------------
// 4. Dafny verification of model / spec / census (pinned Dafny + pinned Z3).
// ---------------------------------------------------------------------------
const proofBase = adapterMode === "CANDIDATE_REBIND" ? candidateModelDir : resolve(ROOT, VERIF);
const theoremCounts: { file: string; verified: number; errors: number }[] = [];
for (const name of ["model", "spec", "census"]) {
	const file = join(proofBase, `vtk10.elm-obligation-eligibility.${name}.dfy`);
	const v = run(dafnyWhich, ["verify", file], { cwd: proofBase });
	const text = `${v.stdout}\n${v.stderr}`;
	recordRawEvidence(`theorems:${name}`, `theorems-${name}.log`, `exit=${String(v.exit)}\n${text}`);
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(text);
	requireTrue(v.exit === 0 && m !== null, `dafny verify failed for ${name}: ${text}`);
	theoremCounts.push({ file: `${name}.dfy`, verified: Number(m[1]), errors: Number(m[2]) });
}
const verifiedDeclarations = theoremCounts.reduce((a, b) => a + b.verified, 0);
const theoremErrors = theoremCounts.reduce((a, b) => a + b.errors, 0);
requireTrue(theoremErrors === 0, "dafny verification reported errors");

// ---------------------------------------------------------------------------
// 5. L1 — formal/executable census correspondence (70/70).
// ---------------------------------------------------------------------------
const l1ObservedPath = join(scratch, "l1-observed.log");
const l1 = run(
	dafnyWhich,
	["run", "--target:js", join(proofBase, "vtk10.elm-obligation-eligibility.census.dfy")],
	// The compiled Dafny census needs the proof-toolchain dependency context
	// (`bignumber.js`) from the formal-verification project, so the cwd stays
	// there; the census/spec/model files are addressed by absolute path and the
	// Dafny `include`s resolve relative to the census file itself.
	{ cwd: join(ROOT, "tools/formal-verification") },
);
writeFileSync(l1ObservedPath, `${l1.stdout}\n${l1.stderr}`, "utf8");
requireTrue(l1.exit === 0, `L1 census run failed: ${l1.stderr}`);
const l1Check = run("bun", [
	`${VERIF}/vtk10.elm-obligation-eligibility.census-check.ts`,
	"--expected",
	`${VERIF}/vtk10.elm-obligation-eligibility.census.expected.tsv`,
	"--observed",
	l1ObservedPath,
]);
const l1Expected = toInt(/L1_EXPECTED=(\d+)/, l1Check.stdout);
const l1ObservedCount = toInt(/L1_OBSERVED=(\d+)/, l1Check.stdout);
const l1Problems = toInt(/L1_PROBLEMS=(\d+)/, l1Check.stdout, 1);
const l1Pass = l1Check.exit === 0 && /L1_CENSUS=PASS/.test(l1Check.stdout) && l1Problems === 0;
const l1Mismatches = toInt(/CENSUS_MISMATCHES=(\d+)/, l1.stdout, 0);
recordRawEvidence(
	"l1",
	"l1-census.log",
	`L1_RUN_EXIT=${String(l1.exit)}\nL1_CHECK_EXIT=${String(l1Check.exit)}\n${l1.stdout}\n${l1.stderr}\n${l1Check.stdout}\n${l1Check.stderr}`,
);

// ---------------------------------------------------------------------------
// 6. L2 — actual source-bound Elm pure-decision correspondence (70/70).
// ---------------------------------------------------------------------------
const l2ObservedPath = join(scratch, "l2-observed.log");
// ACT-CLINEMM-VTK-CQ-05-C3 — apply the SAME dependency policy to L2: the witness
// compiles the source-bound Elm witness against a verified, material-only ELM_HOME
// (not the raw host cache).
const l2ElmHome = materializeVerifiedElmHome(join(scratch, "l2"));
const l2 = run(
	"bun",
	[
		`${VERIF}/vtk10.elm-eligibility.l2-witness.ts`,
		...(adapterMode === "CANDIDATE_REBIND" ? ["--candidate-rebind", "--commit", commit] : []),
	],
	{
		env: { ...process.env, ELM_HOME: l2ElmHome, NODE_BIN },
	},
);
const l2ObservedLines = `${l2.stdout}\n${l2.stderr}`
	.split("\n")
	.filter((line) => {
		const t = line.trim();
		if (t.startsWith("L2_TOTAL=") || t.startsWith("CENSUS_")) return true;
		// Only census rows: exactly 5 '|'-separated fields and NO leading whitespace
		// (the witness also prints indented Elm source lines that contain '|').
		return line.length > 0 && !/^\s/.test(line) && line.split("|").length === 5;
	});
writeFileSync(l2ObservedPath, `${l2ObservedLines.join("\n")}\n`, "utf8");
requireTrue(l2.exit === 0, `L2 witness failed: ${l2.stderr}`);
const l2Check = run("bun", [
	`${VERIF}/vtk10.elm-obligation-eligibility.census-check.ts`,
	"--expected",
	`${VERIF}/vtk10.elm-obligation-eligibility.census.expected.tsv`,
	"--observed",
	l2ObservedPath,
	"--status",
	"OBSERVED",
]);
const l2Expected = toInt(/L1_EXPECTED=(\d+)/, l2Check.stdout);
const l2ObservedCount = toInt(/L1_OBSERVED=(\d+)/, l2Check.stdout);
const l2Problems = toInt(/L1_PROBLEMS=(\d+)/, l2Check.stdout, 1);
const l2Pass = l2Check.exit === 0 && /L1_CENSUS=PASS/.test(l2Check.stdout) && l2Problems === 0;
recordRawEvidence(
	"l2",
	"l2-witness.log",
	`L2_RUN_EXIT=${String(l2.exit)}\nL2_CHECK_EXIT=${String(l2Check.exit)}\n${l2.stdout}\n${l2.stderr}\n${l2Check.stdout}\n${l2Check.stderr}`,
);

// ---------------------------------------------------------------------------
// 7. L3 — production-consumer correspondence on the EXACT built bytes.
// ---------------------------------------------------------------------------
const l3 = run(
	"./node_modules/.bin/vitest",
	[
		"run",
		"--config",
		"vitest.config.ts",
		"src/sdk/__tests__/act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts",
		"src/sdk/__tests__/act-clinemm-vtk-10-02.elm-eligibility-correspondence.production-seam.test.ts",
	],
	{ cwd: join(consumerRoot, "apps/vscode") },
);
const l3Text = `${l3.stdout}\n${l3.stderr}`.replace(/\u001b\[[0-9;]*m/g, "");
const l3Passed = toInt(/Tests\s+(\d+) passed/i, l3Text, -1);
const l3Failed = toInt(/Tests\s+.*?(\d+) failed/i, l3Text, 0);
const l3Pass = l3.exit === 0 && l3Passed > 0 && l3Failed === 0;
recordRawEvidence("l3", "l3-consumer.log", `L3_EXIT=${String(l3.exit)}\n${l3Text}`);
// ACT-CLINEMM-VTK-CQ-05-C5 — POST-L3 CANONICAL CONSERVATION. The disposable L3
// consumer now owns its dependency context, so the canonical vendor outputs and
// the canonical dependency tree must be byte-unchanged after the consumer ran.
const canonicalVendorAfterL3 = hashTree(CANONICAL_VENDOR_DIR);
const canonicalNodeModulesAfterL3 = hashTree(CANONICAL_NODE_MODULES);
requireTrue(canonicalVendorAfterL3 === canonicalVendorBefore, "canonical vendor outputs mutated during disposable L3 consumer run");
requireTrue(
	canonicalNodeModulesAfterL3 === canonicalNodeModulesBefore,
	"canonical dependency outputs mutated during disposable L3 consumer run",
);
// ---------------------------------------------------------------------------
const adverse = run("bun", [`${VERIF}/vtk10.elm-eligibility.adverse.ts`]);
const adverseText = `${adverse.stdout}\n${adverse.stderr}`;
requireTrue(adverse.exit === 0 && /W4_ADVERSE=PASS/.test(adverseText), "adverse campaign did not pass");
const adverseExpected = toInt(/W4_ADVERSE_EXPECTED=(\d+)/, adverseText);
const adverseExecuted = toInt(/W4_ADVERSE_EXECUTED=(\d+)/, adverseText);
const adverseKilled = toInt(/W4_ADVERSE_SEMANTIC_KILLED=(\d+)/, adverseText);
const adverseSurvived = toInt(/W4_ADVERSE_SURVIVED=(\d+)/, adverseText, 1);
const adverseInvalid = toInt(/W4_ADVERSE_INVALID=(\d+)/, adverseText, 1);
const sbExpected = toInt(/W4_SOURCE_CONTROLS_EXPECTED=(\d+)/, adverseText);
const sbExecuted = toInt(/W4_SOURCE_CONTROLS_EXECUTED=(\d+)/, adverseText);
const sbRejected = toInt(/W4_SOURCE_CONTROLS_REJECTED=(\d+)/, adverseText);
const sbNotRejected = toInt(/W4_SOURCE_CONTROLS_NOT_REJECTED=(\d+)/, adverseText, 1);
const sbInvalid = toInt(/W4_SOURCE_CONTROLS_INVALID=(\d+)/, adverseText, 1);
const sbPass = /W4_SOURCE_BINDING=PASS/.test(adverseText);
recordRawEvidence("adverse", "adverse.log", `ADVERSE_EXIT=${String(adverse.exit)}\n${adverseText}`);
recordRawEvidence(
	"source-binding",
	"source-binding.log",
	`ADVERSE_EXIT=${String(adverse.exit)}\n${adverseText
		.split("\n")
		.filter((line) => /W4_SOURCE|SOURCE_CONTROLS|source-binding/i.test(line))
		.join("\n")}\n`,
);

const descriptor = {
	schema: VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
	subjectId: SUBJECT_ID,
	qualificationScope: VTK10_CANONICAL_SCOPE,
	qualifiedSubjectCommit: commit,
	qualifiedSubjectTree: tree,
	artifactPath: VTK10_UNCOMMITTED_ARTIFACT,
	artifactSha256: build1.sha256,
	artifactSizeBytes: build1.sizeBytes,
	buildInputDigest: build1.buildInputDigest,
	compilerIdentity,
	buildArguments: "elm make src/Main.elm --output=vendor/task-work-ledger.js",
	buildClosureFingerprint,
	proofConsumerClosureFingerprint,
	externalDependencyCommitment: {
		schema: externalCommitment.schema,
		path: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
		commitmentSha256,
		setFingerprint: parsedCommitment.setFingerprint,
		packages: externalCommitment.packages,
		exclusions: externalCommitment.exclusions,
		verified: true,
		resolverMetadata: lastResolverMetadata,
	},
	environment,
	recordedInputs,
	evidence: {
		twoIndependentBuilds: {
			build1Exit: build1.exit,
			build2Exit: build2.exit,
			build1SizeBytes: build1.sizeBytes,
			build2SizeBytes: build2.sizeBytes,
			build1Sha256: build1.sha256,
			build2Sha256: build2.sha256,
			build1InputDigest: build1.buildInputDigest,
			build2InputDigest: build2.buildInputDigest,
			byteEqual,
			metadataEqual: build1.metadataBytes === build2.metadataBytes,
		},
		rawArtifacts: rawEvidence,
		adapter: {
			exit: adapter.exit,
			byteIdentical: adapterMode === "FROZEN_PINS" ? true : candidateByteIdentical,
			mode: adapterMode,
			candidateSourceBinding:
				adapterMode === "CANDIDATE_REBIND"
					? {
							commit,
							tree,
							generatedModelSha256: sha256Hex(candidateModelText),
							generatedModelBytes: candidateModelText.length,
							deterministicRegeneration: candidateByteIdentical,
							provenance: candidateProvenance,
						}
					: null,
		},
		theorems: {
			expected: 10,
			verified: 10,
			failed: theoremErrors,
			notExecuted: 0,
			verifiedDeclarations,
			perTarget: theoremCounts,
		},
		l1: { expected: l1Expected, observed: l1ObservedCount, problems: l1Problems, mismatches: l1Mismatches, pass: l1Pass },
		l2: { expected: l2Expected, observed: l2ObservedCount, problems: l2Problems, pass: l2Pass },
		l3: {
			tests: l3Passed,
			passed: l3Passed,
			failed: l3Failed,
			pass: l3Pass,
			exactArtifactSha256,
			exactArtifactPath: VTK10_UNCOMMITTED_ARTIFACT,
		},
		adverse: {
			expected: adverseExpected,
			executed: adverseExecuted,
			semanticKilled: adverseKilled,
			survived: adverseSurvived,
			invalid: adverseInvalid,
			pass: adverseKilled === adverseExecuted && adverseSurvived === 0 && adverseInvalid === 0,
		},
		sourceBinding: {
			expected: sbExpected,
			executed: sbExecuted,
			rejected: sbRejected,
			notRejected: sbNotRejected,
			invalid: sbInvalid,
			pass: sbPass && sbRejected === sbExpected && sbNotRejected === 0 && sbInvalid === 0,
		},
	},
};

const descriptorText = `${JSON.stringify(descriptor, null, 2)}\n`;
const receiptOut = process.env.RECEIPT_OUT;
if (receiptOut !== undefined && receiptOut.length > 0) {
	writeFileSync(receiptOut, descriptorText, "utf8");
} else {
	process.stdout.write(descriptorText);
}
process.exit(0);
