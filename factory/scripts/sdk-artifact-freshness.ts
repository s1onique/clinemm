#!/usr/bin/env bun
/**
 * ACT-CLINEMM-SDK-AFV-01 — SDK artifact freshness prerequisite (Route A).
 *
 * A production-seam qualification witness that consumes COMPILED workspace SDK
 * packages (e.g. `@cline/agents` resolves to `sdk/packages/agents/dist/index.js`)
 * must not silently qualify a STALE or UNBOUND artifact. This module is the
 * single narrow prerequisite:
 *
 *   resolve the actual route artifacts
 *     -> discover the compiled build closure + dependency order
 *     -> verified rebuild of that closure (fresh-only, no cache reuse)
 *     -> verify produced output bytes exist
 *     -> bind source-input identity + output identity into a receipt
 *     -> the canonical launcher re-verifies the receipt AFTER the witness runs
 *
 * Route A ("verified prerequisite rebuild") is used because the closure is small
 * and the real builders are cheap (shared ~1.6s, llms ~2s, agents ~1s) and the
 * dependency order is straight-line (shared -> llms -> agents).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export type FreshnessOutcome =
	| "FRESH_VERIFIED"
	| "FRESH_AFTER_REBUILD"
	| "SOURCE_DIRECT_VERIFIED"
	| "STALE_OR_UNBOUND"
	| "RESOLUTION_MISMATCH"
	| "BUILD_FAILED"
	| "INPUT_CHANGED"
	| "UNSUPPORTED_ROUTE";

export type ArtifactKind = "compiled-dist" | "source-direct" | "foreign";

export interface ResolvedArtifact {
	readonly specifier: string;
	readonly packageName: string | null;
	readonly packageDir: string | null;
	readonly resolvedPath: string;
	readonly realPath: string;
	readonly kind: ArtifactKind;
}

export interface FileHash {
	readonly path: string;
	readonly sha256: string;
}

export interface PackageIdentity {
	readonly name: string;
	readonly dir: string;
	readonly inputDigest: string;
	readonly inputFiles: FileHash[];
	readonly distDigest: string | null;
	readonly distFiles: FileHash[];
}

export interface FreshnessReceipt {
	readonly outcome: FreshnessOutcome;
	readonly subjectHead: string | null;
	readonly subjectTree: string | null;
	readonly bunVersion: string | null;
	readonly config: string;
	readonly configAliasCount: number;
	readonly requestedSpecifiers: string[];
	readonly artifacts: ResolvedArtifact[];
	readonly closureOrder: string[];
	readonly packages: PackageIdentity[];
	readonly buildLog: { name: string; status: number; durationMs: number }[];
	readonly diagnostics: string[];
	readonly durationMs: number;
}

export function sha256Hex(data: string | Buffer): string {
	return createHash("sha256").update(data).digest("hex");
}

export function sha256File(path: string): string | null {
	try {
		return sha256Hex(readFileSync(path));
	} catch {
		return null;
	}
}

function toPosix(p: string): string {
	return p.split(sep).join("/");
}

/** Deterministic sorted walk of regular files under `root`, skipping `exclude`. */
export function walkFiles(root: string, exclude: readonly string[] = []): string[] {
	const out: string[] = [];
	const excluded = new Set(exclude);
	const visit = (dir: string): void => {
		let entries: import("node:fs").Dirent[];
		try {
			entries = readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
		for (const entry of entries) {
			if (excluded.has(entry.name)) continue;
			const full = join(dir, entry.name);
			if (entry.isDirectory()) {
				visit(full);
			} else if (entry.isFile()) {
				out.push(full);
			}
		}
	};
	visit(root);
	out.sort((a, b) => (toPosix(a) < toPosix(b) ? -1 : toPosix(a) > toPosix(b) ? 1 : 0));
	return out;
}

export function hashTree(
	root: string,
	base: string,
	exclude: readonly string[] = [],
): { digest: string; files: FileHash[] } {
	const files: FileHash[] = [];
	const lines: string[] = [];
	for (const abs of walkFiles(root, exclude)) {
		const rel = toPosix(relative(base, abs));
		const sha = sha256File(abs);
		if (sha === null) continue;
		files.push({ path: rel, sha256: sha });
		lines.push(`${rel}\u0000${sha}`);
	}
	return { digest: sha256Hex(lines.join("\n")), files };
}

/** Source-build inputs of a package: everything except dist/node_modules. */
export function computePackageInputIdentity(pkgDir: string, name: string): PackageIdentity {
	const { digest, files } = hashTree(pkgDir, pkgDir, ["dist", "node_modules", ".turbo"]);
	const distDir = join(pkgDir, "dist");
	let distDigest: string | null = null;
	let distFiles: FileHash[] = [];
	if (existsSync(distDir) && statSync(distDir).isDirectory()) {
		const d = hashTree(distDir, pkgDir, ["node_modules"]);
		distDigest = d.digest;
		distFiles = d.files;
	}
	return {
		name,
		dir: pkgDir,
		inputDigest: digest,
		inputFiles: files,
		distDigest,
		distFiles,
	};
}

export function readPackageJson(pkgDir: string): Record<string, unknown> | null {
	const p = join(pkgDir, "package.json");
	if (!existsSync(p)) return null;
	try {
		return JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
	} catch {
		return null;
	}
}

/** Workspace `@cline/*` dependencies declared by a package. */
export function workspaceDeps(pkgDir: string): string[] {
	const json = readPackageJson(pkgDir);
	if (!json) return [];
	const deps = (json.dependencies ?? {}) as Record<string, string>;
	return Object.keys(deps)
		.filter((d) => d.startsWith("@cline/"))
		.sort();
}

/** Absolute path containment guard (F-05): resolved path must live inside repoRoot. */
export function isInsideRepo(repoRoot: string, candidate: string): boolean {
	const rel = relative(repoRoot, candidate);
	return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

export function realpathOrNull(p: string): string | null {
	try {
		return realpathSync(p);
	} catch {
		return null;
	}
}

/** Alias entry shape as produced by a vite/vitest `defineConfig` alias array. */
export interface AliasEntry {
	readonly find: string | RegExp;
	readonly replacement: string;
}

/**
 * Resolve a specifier using the route's alias table first (the runner does the
 * same), then Bun's own resolver for unaliased specifiers. Returns the raw and
 * realpath identities.
 */
export function resolveSpecifier(
	specifier: string,
	aliases: readonly AliasEntry[],
	baseDir: string,
): { resolvedPath: string; realPath: string } | null {
	let aliased: string | null = null;
	for (const entry of aliases) {
		if (typeof entry.find === "string") {
			if (entry.find === specifier) {
				aliased = entry.replacement;
				break;
			}
			if (entry.find.startsWith("@cline") && specifier.startsWith(`${entry.find}/`)) {
				aliased = join(entry.replacement, specifier.slice(entry.find.length + 1));
				break;
			}
		} else if (entry.find.test(specifier)) {
			aliased = entry.replacement;
			break;
		}
	}
	if (aliased !== null) {
		const raw = isAbsolute(aliased) ? aliased : resolve(baseDir, aliased);
		return { resolvedPath: raw, realPath: realpathOrNull(raw) ?? raw };
	}
	try {
		const resolved = Bun.resolveSync(specifier, baseDir);
		return { resolvedPath: resolved, realPath: realpathOrNull(resolved) ?? resolved };
	} catch {
		return null;
	}
}

/**
 * Classify a resolved artifact path against the repository SDK package layout.
 * `compiled-dist` = a built artifact under sdk/packages/<pkg>/dist;
 * `source-direct` = TypeScript source the runner aliases directly;
 * `foreign` = anything else (unsupported / wrong checkout).
 */
export function classifyResolvedArtifact(
	repoRoot: string,
	realPath: string,
): { kind: ArtifactKind; packageName: string | null; packageDir: string | null } {
	if (!isInsideRepo(repoRoot, realPath)) {
		return { kind: "foreign", packageName: null, packageDir: null };
	}
	const sdkRoot = join(repoRoot, "sdk", "packages");
	const rel = relative(sdkRoot, realPath);
	if (rel.startsWith("..") || isAbsolute(rel)) {
		return { kind: "foreign", packageName: null, packageDir: null };
	}
	const pkgDirName = rel.split(sep)[0];
	const pkgDir = join(sdkRoot, pkgDirName);
	const json = readPackageJson(pkgDir);
	const name = typeof json?.name === "string" ? json.name : null;
	const rest = rel.split(sep).slice(1);
	if (rest[0] === "dist") return { kind: "compiled-dist", packageName: name, packageDir: pkgDir };
	return { kind: "source-direct", packageName: name, packageDir: pkgDir };
}

/** Map `@cline/<x>` package name -> its workspace directory under sdk/packages. */
export function discoverWorkspacePackages(repoRoot: string): Map<string, string> {
	const map = new Map<string, string>();
	const sdkRoot = join(repoRoot, "sdk", "packages");
	let dirs: string[] = [];
	try {
		dirs = readdirSync(sdkRoot, { withFileTypes: true })
			.filter((e) => e.isDirectory())
			.map((e) => e.name);
	} catch {
		return map;
	}
	for (const dir of dirs) {
		const pkgDir = join(sdkRoot, dir);
		const json = readPackageJson(pkgDir);
		if (typeof json?.name === "string") map.set(json.name, pkgDir);
	}
	return map;
}

/**
 * Compute the compiled build closure for the given set of package names and
 * order it dependency-first (transitive `@cline/*` workspace deps precede their
 * dependents). Returns a deterministic order.
 */
export function computeBuildClosure(
	pkgNames: string[],
	workspace: Map<string, string>,
): { order: string[]; missingDeps: string[] } {
	const closure = new Set<string>();
	const missingDeps: string[] = [];
	const visit = (name: string): void => {
		if (closure.has(name)) return;
		closure.add(name);
		const dir = workspace.get(name);
		if (!dir) {
			missingDeps.push(name);
			return;
		}
		for (const dep of workspaceDeps(dir)) visit(dep);
	};
	for (const name of pkgNames) visit(name);
	// Topological order (dependency-first) via DFS on the closure.
	const order: string[] = [];
	const seen = new Set<string>();
	const topo = (name: string): void => {
		if (seen.has(name)) return;
		seen.add(name);
		const dir = workspace.get(name);
		if (dir) {
			for (const dep of workspaceDeps(dir)) if (closure.has(dep)) topo(dep);
		}
		order.push(name);
	};
	for (const name of [...closure].sort()) topo(name);
	return { order, missingDeps };
}

export function gitSubject(repoRoot: string): { head: string | null; tree: string | null } {
	const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" });
	const tree = spawnSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repoRoot, encoding: "utf8" });
	return {
		head: head.status === 0 ? head.stdout.trim() : null,
		tree: tree.status === 0 ? tree.stdout.trim() : null,
	};
}

/** Run the package's real `build` script via bun, isolated PATH includes bun. */
export function runPackageBuild(pkgDir: string): { status: number; stdout: string; stderr: string } {
	const bunBin = process.execPath;
	const env = { ...process.env };
	env.PATH = `${dirname(bunBin)}${delimiter}${env.PATH ?? ""}`;
	const res = spawnSync(bunBin, ["run", "build"], {
		cwd: pkgDir,
		env,
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	});
	return {
		status: res.status ?? 1,
		stdout: res.stdout ?? "",
		stderr: res.stderr ?? "",
	};
}

/** Read the package.json declared bundle+types entrypoints (relative paths). */
export function declaredEntrypoints(pkgDir: string): string[] {
	const json = readPackageJson(pkgDir);
	if (!json) return [];
	const out = new Set<string>();
	if (typeof json.main === "string") out.add(json.main.replace(/^\.\//, ""));
	return [...out].sort();
}

export interface PrepareOptions {
	readonly repoRoot: string;
	readonly configPath: string;
	readonly baseDir: string;
	readonly specifiers: string[];
	readonly rebuild?: boolean;
}

export interface PrepareResult {
	readonly outcome: FreshnessOutcome;
	readonly ok: boolean;
	readonly receipt: FreshnessReceipt;
	readonly exitCode: number;
	readonly correctiveAction: string | null;
}

interface LoadedConfig {
	aliases: AliasEntry[];
}

async function loadConfigAliases(configPath: string): Promise<LoadedConfig> {
	const mod = (await import(configPath)) as { default?: { resolve?: { alias?: unknown } } };
	const raw = mod.default?.resolve?.alias;
	const aliases: AliasEntry[] = [];
	if (Array.isArray(raw)) {
		for (const entry of raw) {
			if (entry && typeof entry === "object" && "find" in entry && "replacement" in entry) {
				aliases.push({
					find: (entry as { find: string | RegExp }).find,
					replacement: String((entry as { replacement: string }).replacement),
				});
			}
		}
	} else if (raw && typeof raw === "object") {
		for (const [find, replacement] of Object.entries(raw as Record<string, unknown>)) {
			aliases.push({ find, replacement: String(replacement) });
		}
	}
	return { aliases };
}

/** Recompute the live input + dist identity of every closure package. */
export function recomputeIdentities(
	closureOrder: string[],
	workspace: Map<string, string>,
): PackageIdentity[] {
	return closureOrder.map((name) => {
		const dir = workspace.get(name);
		if (!dir) {
			return {
				name,
				dir: "<missing>",
				inputDigest: "<missing>",
				inputFiles: [],
				distDigest: null,
				distFiles: [],
			};
		}
		return computePackageInputIdentity(dir, name);
	});
}

export function identityDigestMap(identities: PackageIdentity[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (const id of identities) {
		out[id.name] = `${id.inputDigest}:${id.distDigest ?? "<none>"}`;
	}
	return out;
}

/**
 * Source/build INPUT digest map only (excludes output dist digest). Used to
 * detect concurrent SOURCE edits during the build window — the output digest is
 * expected to change as a result of building and is not an input change.
 */
export function inputDigestMap(identities: PackageIdentity[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (const id of identities) out[id.name] = id.inputDigest;
	return out;
}

const QUALIFYING: ReadonlySet<FreshnessOutcome> = new Set<FreshnessOutcome>([
	"FRESH_AFTER_REBUILD",
	"FRESH_VERIFIED",
	"SOURCE_DIRECT_VERIFIED",
]);

/**
 * Route A prerequisite: resolve the route's actual artifacts, discover the
 * compiled closure, rebuild it dependency-first, verify produced bytes, and bind
 * source-input + output identity into a receipt.
 */
export async function prepareFreshSdkArtifacts(options: PrepareOptions): Promise<PrepareResult> {
	const startedAt = Date.now();
	const { repoRoot, configPath, baseDir, specifiers, rebuild = true } = options;
	const diagnostics: string[] = [];
	const subject = gitSubject(repoRoot);
	const bunVersion = (() => {
		const r = spawnSync(process.execPath, ["--version"], { encoding: "utf8" });
		return r.status === 0 ? r.stdout.trim() : null;
	})();

	const { aliases } = await loadConfigAliases(configPath);

	const artifacts: ResolvedArtifact[] = [];
	for (const specifier of specifiers) {
		const resolved = resolveSpecifier(specifier, aliases, baseDir);
		if (!resolved) {
			diagnostics.push(`specifier unresolved: ${specifier}`);
			continue;
		}
		const cls = classifyResolvedArtifact(repoRoot, resolved.realPath);
		artifacts.push({
			specifier,
			packageName: cls.packageName,
			packageDir: cls.packageDir,
			resolvedPath: resolved.resolvedPath,
			realPath: resolved.realPath,
			kind: cls.kind,
		});
	}

	const foreign = artifacts.filter((a) => a.kind === "foreign");
	const compiled = artifacts.filter((a) => a.kind === "compiled-dist");
	const sourceDirect = artifacts.filter((a) => a.kind === "source-direct");

	const workspace = discoverWorkspacePackages(repoRoot);
	const compiledNames = [...new Set(compiled.map((a) => a.packageName).filter((n): n is string => !!n))];
	const { order, missingDeps } = computeBuildClosure(compiledNames, workspace);

	const done = (
		outcome: FreshnessOutcome,
		packages: PackageIdentity[],
		buildLog: { name: string; status: number; durationMs: number }[],
		correctiveAction: string | null,
	): PrepareResult => {
		const receipt: FreshnessReceipt = {
			outcome,
			subjectHead: subject.head,
			subjectTree: subject.tree,
			bunVersion,
			config: configPath,
			configAliasCount: aliases.length,
			requestedSpecifiers: specifiers,
			artifacts,
			closureOrder: order,
			packages,
			buildLog,
			diagnostics,
			durationMs: Date.now() - startedAt,
		};
		return {
			outcome,
			ok: QUALIFYING.has(outcome),
			receipt,
			exitCode: QUALIFYING.has(outcome) ? 0 : 1,
			correctiveAction,
		};
	};

	if (foreign.length > 0) {
		diagnostics.push(...foreign.map((f) => `foreign/unsupported resolved artifact: ${f.realPath}`));
		return done("UNSUPPORTED_ROUTE", [], [], "Resolve the covered specifiers inside this checkout's sdk/packages (dist or source).");
	}
	if (missingDeps.length > 0) {
		diagnostics.push(...missingDeps.map((d) => `missing workspace package for closure: ${d}`));
		return done("RESOLUTION_MISMATCH", [], [], "Ensure the compiled closure packages exist under sdk/packages.");
	}
	if (compiled.length === 0) {
		if (sourceDirect.length > 0) {
			return done("SOURCE_DIRECT_VERIFIED", recomputeIdentities([], workspace), [], null);
		}
		diagnostics.push("no artifacts resolved for the requested specifiers");
		return done("RESOLUTION_MISMATCH", [], [], "Pass the covered @cline/* specifiers for the route.");
	}

	const before = recomputeIdentities(order, workspace);
	const buildLog: { name: string; status: number; durationMs: number }[] = [];

	for (const name of order) {
		const dir = workspace.get(name);
		if (!dir) {
			diagnostics.push(`closure package dir missing: ${name}`);
			return done("RESOLUTION_MISMATCH", before, buildLog, "Ensure the compiled closure packages exist under sdk/packages.");
		}
		const t0 = Date.now();
		const res = runPackageBuild(dir);
		buildLog.push({ name, status: res.status, durationMs: Date.now() - t0 });
		if (res.status !== 0) {
			diagnostics.push(`build failed for ${name}: exit ${res.status}`);
			const tail = `${res.stderr}\n${res.stdout}`.trim().split("\n").slice(-8).join("\n");
			diagnostics.push(`build output tail: ${tail}`);
			return done("BUILD_FAILED", before, buildLog, `Fix the ${name} build before qualifying a witness.`);
		}
		for (const entry of declaredEntrypoints(dir)) {
			const outPath = join(dir, entry);
			if (!existsSync(outPath) || (sha256File(outPath) ?? "").length === 0) {
				diagnostics.push(`build returned 0 but expected artifact missing/empty: ${name} -> ${entry}`);
				return done("BUILD_FAILED", before, buildLog, `Ensure ${name} build actually produces ${entry}.`);
			}
		}
	}

	const after = recomputeIdentities(order, workspace);
	const beforeInputs = inputDigestMap(before);
	const afterInputs = inputDigestMap(after);
	for (const name of order) {
		if (beforeInputs[name] !== afterInputs[name]) {
			diagnostics.push(`source/build input changed during prerequisite for ${name}`);
			return done("INPUT_CHANGED", after, buildLog, "Re-run the prerequisite with no concurrent source edits.");
		}
	}
	return done(rebuild ? "FRESH_AFTER_REBUILD" : "FRESH_VERIFIED", after, buildLog, null);
}

/**
 * Re-verify a prior receipt against the CURRENT live state (AFV-07: detect any
 * relevant input or artifact change between prerequisite and qualification
 * acceptance). Returns null when the receipt still holds, else the mismatch.
 */
export async function reverifyReceipt(
	receipt: FreshnessReceipt,
	repoRoot: string,
): Promise<string | null> {
	const workspace = discoverWorkspacePackages(repoRoot);
	const live = recomputeIdentities(receipt.closureOrder, workspace);
	const recorded = identityDigestMap(receipt.packages);
	const now = identityDigestMap(live);
	for (const name of receipt.closureOrder) {
		if (recorded[name] !== now[name]) {
			return `receipt identity mismatch for ${name}: recorded=${recorded[name]} now=${now[name]}`;
		}
	}
	// Also confirm the recorded artifacts still resolve to the same real path.
	const { aliases } = await loadConfigAliases(receipt.config);
	for (const art of receipt.artifacts) {
		const resolved = resolveSpecifier(art.specifier, aliases, dirname(receipt.config));
		if (!resolved) return `artifact no longer resolves: ${art.specifier}`;
		if (resolved.realPath !== art.realPath) {
			return `artifact realpath changed for ${art.specifier}: ${art.realPath} -> ${resolved.realPath}`;
		}
	}
	return null;
}

interface CliArgs {
	config: string;
	baseDir: string;
	specifiers: string[];
}

function parseCli(argv: string[]): CliArgs {
	const configIdx = argv.indexOf("--config");
	const baseIdx = argv.indexOf("--base-dir");
	const specIdx = argv.indexOf("--specifiers");
	const config = configIdx >= 0 ? argv[configIdx + 1] : "apps/vscode/vitest.config.ts";
	const baseDir = baseIdx >= 0 ? argv[baseIdx + 1] : "apps/vscode";
	const specifiers =
		specIdx >= 0
			? argv[specIdx + 1]
					.split(",")
					.map((s) => s.trim())
					.filter((s) => s.length > 0)
			: ["@cline/agents", "@cline/shared", "@cline/llms"];
	return { config, baseDir, specifiers };
}

async function main(): Promise<void> {
	const repoRoot = process.cwd();
	const args = parseCli(process.argv.slice(2));
	const configPath = resolve(repoRoot, args.config);
	const baseDir = resolve(repoRoot, args.baseDir);
	const result = await prepareFreshSdkArtifacts({
		repoRoot,
		configPath,
		baseDir,
		specifiers: args.specifiers,
	});
	const out = {
		outcome: result.outcome,
		ok: result.ok,
		correctiveAction: result.correctiveAction,
		receipt: {
			...result.receipt,
			// Normalize package dirs to checkout-relative paths for persistence.
			packages: result.receipt.packages.map((p) => ({
				...p,
				dir: p.dir === "<missing>" ? p.dir : toPosix(relative(repoRoot, p.dir)),
			})),
		},
	};
	process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
	process.exit(result.exitCode);
}

if (import.meta.main) {
	await main();
}
