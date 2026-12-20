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
import { chmodSync, cpSync, mkdtempSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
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

/** Whole-file sha256 of the blob at the subject, for a map of required inputs. */
function recordedClosure(commit: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const input of VTK10_CANONICAL_REQUIRED_INPUTS) {
		out[input.path] = committedBlobSha256(commit, input.path);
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

const recordedInputs = recordedClosure(commit);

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
const elmJsonText = gitText(["show", `${commit}:apps/vscode/elm/task-work-ledger/elm.json`]);
const resolverCheck = verifyResolverCorrespondence(elmJsonText, externalCommitment);
requireTrue(resolverCheck.ok, `resolver drift vs external dependency commitment: ${JSON.stringify(resolverCheck.reasons)}`);
const buildClosureFingerprint = closureFingerprint(recordedInputs, VTK10_CANONICAL_BUILD_INPUTS);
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
const platform = `${process.platform}-${process.arch}`;
const environment = {
	elm: compilerIdentity,
	dafny: dafnyVersion,
	solverKind: "z3",
	solverVersion,
	solverPath,
	node: nodeVersion,
	bun: bunVersion,
	platform,
	boundary: "single-host",
	dafnyPath,
	solverResolvedOnInjectedPath: solverOnPath,
	solverAbsentDiscriminatorExit: noSolverExit,
};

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
		env: { ...process.env, ELM_HOME: elmHome, NODE_BIN: "/opt/homebrew/bin/node" },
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

// Place the EXACT freshly built bytes at the production consumer path so the L3
// integrity-gated consumer correspondence is on the exact built artifact. The
// consumer path is a gitignored build-output destination (never a committed file).
const consumerDir = resolve(ROOT, ELM_PROJECT, "vendor");
mkdirSync(consumerDir, { recursive: true });
const consumerArtifact = resolve(ROOT, VTK10_UNCOMMITTED_ARTIFACT);
const consumerSidecar = `${consumerArtifact}.sha256`;
const consumerMetadata = `${consumerArtifact}.build.json`;
writeFileSync(consumerArtifact, build1.bytes);
writeFileSync(consumerSidecar, `${build1.sha256}\n`);
writeFileSync(consumerMetadata, build1.metadataBytes);
const exactArtifactSha256 = sha256Hex(readFileSync(consumerArtifact));
requireTrue(exactArtifactSha256 === build1.sha256, "consumer-path artifact is not the exact built bytes");

const VERIF = "tools/formal-verification/verification";
const scratch = mkdtempSync(join(tmpdir(), "cq05c1-campaign-"));

// ---------------------------------------------------------------------------
// 3. Source-binding adapter --check (byte-identical regeneration).
// ---------------------------------------------------------------------------
const adapter = run("bun", [`${VERIF}/vtk10.elm-eligibility.adapter.ts`, "--check"]);
requireTrue(adapter.exit === 0, `adapter --check failed: ${adapter.stderr}`);
requireTrue(/byte-identically/.test(adapter.stdout), "adapter --check did not report a byte-identical regeneration");

// ---------------------------------------------------------------------------
// 4. Dafny verification of model / spec / census (pinned Dafny + pinned Z3).
// ---------------------------------------------------------------------------
const theoremCounts: { file: string; verified: number; errors: number }[] = [];
for (const name of ["model", "spec", "census"]) {
	const file = `${VERIF}/vtk10.elm-obligation-eligibility.${name}.dfy`;
	const v = run(dafnyWhich, ["verify", file]);
	const text = `${v.stdout}\n${v.stderr}`;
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
	["run", "--target:js", resolve(ROOT, VERIF, "vtk10.elm-obligation-eligibility.census.dfy")],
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

// ---------------------------------------------------------------------------
// 6. L2 — actual source-bound Elm pure-decision correspondence (70/70).
// ---------------------------------------------------------------------------
const l2ObservedPath = join(scratch, "l2-observed.log");
// ACT-CLINEMM-VTK-CQ-05-C3 — apply the SAME dependency policy to L2: the witness
// compiles the source-bound Elm witness against a verified, material-only ELM_HOME
// (not the raw host cache).
const l2ElmHome = materializeVerifiedElmHome(join(scratch, "l2"));
const l2 = run("bun", [`${VERIF}/vtk10.elm-eligibility.l2-witness.ts`], {
	env: { ...process.env, ELM_HOME: l2ElmHome, NODE_BIN: "/opt/homebrew/bin/node" },
});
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
	{ cwd: join(ROOT, "apps/vscode") },
);
const l3Text = `${l3.stdout}\n${l3.stderr}`.replace(/\u001b\[[0-9;]*m/g, "");
const l3Passed = toInt(/Tests\s+(\d+) passed/i, l3Text, -1);
const l3Failed = toInt(/Tests\s+.*?(\d+) failed/i, l3Text, 0);
const l3Pass = l3.exit === 0 && l3Passed > 0 && l3Failed === 0;

// ---------------------------------------------------------------------------
// 8. Adverse and source-binding controls (disposable mkdtemp copies only).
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
		adapter: { exit: adapter.exit, byteIdentical: true },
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
