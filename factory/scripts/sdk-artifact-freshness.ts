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
import {
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
} from "node:fs";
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
	/** Content identity of the resolved required artifact (null when unreadable). */
	readonly fileSha256: string | null;
}

/**
 * ACT-CLINEMM-SDK-AFV-01-C1 — the single gate-owned supported route profile.
 *
 * Production qualification authority lives HERE, not in caller arguments. A
 * caller cannot narrow the specifier coverage, substitute a fixture config, or
 * point the route at another base dir and still receive a production PASS.
 *
 * `requiredSpecifiers` are the COMPILED artifacts the route consumes; each must
 * resolve to a built `sdk/packages/<pkg>/dist` artifact.
 *
 * `requiredSourceDirectSpecifiers` are the SOURCE-DIRECT inputs the selected
 * witnesses genuinely consume (C2-F2). They are resolved, classified,
 * containment-checked and byte-bound into `sourceDirectFiles` — they are
 * deliberately NOT folded into the compiled build closure: a source alias must
 * never become a compiled-build dependency by naming convention.
 */
export interface SupportedRouteProfile {
	readonly name: string;
	readonly config: string;
	readonly baseDir: string;
	readonly requiredSpecifiers: readonly string[];
	readonly requiredSourceDirectSpecifiers: readonly string[];
}

export const SUPPORTED_ROUTE_PROFILE: SupportedRouteProfile = {
	name: "vscode-vitest-base-sdk-route",
	config: "apps/vscode/vitest.config.ts",
	baseDir: "apps/vscode",
	requiredSpecifiers: ["@cline/shared", "@cline/llms", "@cline/agents"],
	// `@cline/core` is aliased by the base route to the vitest source stub
	// (`apps/vscode/src/test/cline-core-vitest-stub.ts`), which the selected
	// witnesses import for `createShellTool`/`commandHostAuthorization`.
	requiredSourceDirectSpecifiers: ["@cline/core"],
};

/** Actual resolution observed through the installed runner (Vite) resolver. */
export interface RunnerObservation {
	readonly specifier: string;
	readonly resolvedId: string | null;
	readonly realPath: string | null;
	readonly external: boolean;
	readonly matchesArtifact: boolean;
}

export interface FileHash {
	readonly path: string;
	/** Absolute realpath of the bound identity (source-direct inputs bind this). */
	readonly realPath?: string;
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
	/** Receipt schema identity — bumped when the binding surface changes. */
	readonly schema: string;
	readonly outcome: FreshnessOutcome;
	readonly routeProfile: string | null;
	readonly subjectHead: string | null;
	readonly subjectTree: string | null;
	readonly bunVersion: string | null;
	readonly runnerIdentity: { vitest: string | null; vite: string | null };
	readonly config: string;
	readonly configDigest: string | null;
	readonly configAliasCount: number;
	readonly baseDir: string;
	readonly requestedSpecifiers: string[];
	readonly artifacts: ResolvedArtifact[];
	readonly runnerObservations: RunnerObservation[];
	readonly sourceDirectFiles: FileHash[];
	readonly closureOrder: string[];
	readonly packages: PackageIdentity[];
	readonly generation: { name: string; cleanedOutputRoot: string; requiredOutputs: string[] }[];
	readonly buildLog: { name: string; status: number; durationMs: number }[];
	readonly diagnostics: string[];
	readonly durationMs: number;
}

export const RECEIPT_SCHEMA = "afv-freshness-receipt-v2";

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
		// C2-F2: the base route aliases `@cline/core` to a repo-internal source
		// stub OUTSIDE `sdk/packages` (`apps/vscode/src/test/...`). A repo-internal
		// non-dist source file is `source-direct` (not foreign, not compiled).
		// Anything outside the checkout stays `foreign`.
		return { kind: "source-direct", packageName: null, packageDir: null };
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
	if (typeof json.types === "string") out.add(json.types.replace(/^\.\//, ""));
	const exp = json.exports as Record<string, unknown> | undefined;
	const rootExp = exp && typeof exp === "object" ? (exp["."] as Record<string, unknown> | undefined) : undefined;
	if (rootExp && typeof rootExp.types === "string") out.add(String(rootExp.types).replace(/^\.\//, ""));
	if (rootExp && typeof rootExp.import === "string") out.add(String(rootExp.import).replace(/^\.\//, ""));
	return [...out].sort();
}

/**
 * Verify that `<pkgDir>/dist` is a real, checkout-owned generated output root:
 * resolvable package inside the repository, `dist` either absent or a regular
 * directory (never a symlink) that realpaths inside the package. Refuses
 * ambiguous / foreign / symlinked output locations.
 */
export function validateOwnedOutputRoot(
	repoRoot: string,
	pkgDir: string,
): { ok: boolean; reason: string | null; distDir: string } {
	const distDir = join(pkgDir, "dist");
	const pkgReal = realpathOrNull(pkgDir);
	const repoReal = realpathOrNull(repoRoot);
	if (!pkgReal || !repoReal) {
		return { ok: false, reason: `package or repo root unresolvable: ${pkgDir}`, distDir };
	}
	if (!isInsideRepo(repoReal, pkgReal)) {
		return { ok: false, reason: `package dir outside repository: ${pkgDir}`, distDir };
	}
	let st: import("node:fs").Stats | null = null;
	try {
		st = lstatSync(distDir);
	} catch {
		st = null; // absent is acceptable (will be produced by the build)
	}
	if (st === null) return { ok: true, reason: null, distDir };
	if (st.isSymbolicLink()) {
		return { ok: false, reason: `generated output root is a symlink: ${distDir}`, distDir };
	}
	if (!st.isDirectory()) {
		return { ok: false, reason: `generated output root is not a directory: ${distDir}`, distDir };
	}
	const distReal = realpathOrNull(distDir);
	if (!distReal || !isInsideRepo(repoReal, distReal)) {
		return { ok: false, reason: `generated output root escapes repository: ${distDir}`, distDir };
	}
	if (distReal !== join(pkgReal, "dist")) {
		return { ok: false, reason: `generated output root resolves unexpectedly: ${distReal}`, distDir };
	}
	return { ok: true, reason: null, distDir };
}

/**
 * Narrowly prepare a required package's owned generated output root before its
 * real build, so a pre-existing (possibly stale) artifact can never be mistaken
 * for newly produced output. Only the verified owned `dist` root is removed.
 */
export function prepareOwnedOutputRoot(
	repoRoot: string,
	pkgDir: string,
): { ok: boolean; reason: string | null; distDir: string } {
	const v = validateOwnedOutputRoot(repoRoot, pkgDir);
	if (!v.ok) return v;
	if (existsSync(v.distDir)) rmSync(v.distDir, { recursive: true, force: true });
	return { ok: true, reason: null, distDir: v.distDir };
}

/**
 * Required produced outputs for a closure package: every actually-resolved
 * route artifact that belongs to the package, plus the declared entrypoints.
 * Used to refuse a build that returned 0 without producing the required files.
 */
export function requiredOutputsForPackage(
	pkgDir: string,
	resolvedRealPaths: readonly string[],
): string[] {
	const out = new Set<string>();
	const pkgReal = realpathOrNull(pkgDir) ?? pkgDir;
	for (const p of resolvedRealPaths) {
		const real = realpathOrNull(p) ?? p;
		const rel = relative(pkgReal, real);
		if (rel !== "" && !rel.startsWith("..") && !isAbsolute(rel) && rel.split(sep)[0] === "dist") {
			out.add(rel.split(sep).join("/"));
		}
	}
	for (const entry of declaredEntrypoints(pkgDir)) out.add(entry);
	return [...out].sort();
}

/**
 * A required produced output must be a regular, non-symlink, READABLE file
 * carrying nonzero BYTES.
 *
 * ACT-CLINEMM-SDK-AFV-01-C2 (C2-F1): the previous check tested the length of
 * the sha256 hex STRING, which is always 64 hex characters — even for a
 * zero-byte file — so an empty builder output qualified. Byte length is the
 * authoritative non-emptiness observation; the hex string length is not.
 */
export function isProducedRegularOutput(absPath: string): boolean {
	let st: import("node:fs").Stats | null = null;
	try {
		st = lstatSync(absPath);
	} catch {
		return false;
	}
	if (st === null || st.isSymbolicLink() || !st.isFile()) return false;
	if (st.size <= 0) return false;
	try {
		return readFileSync(absPath).length > 0;
	} catch {
		return false;
	}
}

export interface PrepareOptions {
	readonly repoRoot: string;
	readonly configPath: string;
	readonly baseDir: string;
	readonly specifiers: string[];
	readonly rebuild?: boolean;
	/**
	 * Gate-owned route profile. When present the invocation is a PRODUCTION
	 * qualification: config/base must equal the profile exactly, the specifier
	 * set must be complete and identical, compiled/source classification must
	 * match, and the actual runner (Vite) resolver must agree with the resolved
	 * required artifact identities. Fixture DI omits it.
	 */
	readonly routeProfile?: SupportedRouteProfile | null;
	/** Observe actual runner resolution (default: enabled when a profile is set). */
	readonly runnerObservation?: boolean;
}

/** Installed runner identity (read from the checkout's node_modules). */
export function readRunnerIdentity(repoRoot: string): { vitest: string | null; vite: string | null } {
	const read = (rel: string): string | null => {
		try {
			const json = JSON.parse(readFileSync(join(repoRoot, "node_modules", rel, "package.json"), "utf8")) as {
				version?: string;
			};
			return typeof json.version === "string" ? json.version : null;
		} catch {
			return null;
		}
	};
	let vite: string | null = null;
	try {
		const vitestReal = realpathSync(join(repoRoot, "node_modules", "vitest"));
		const vitePkg = join(dirname(vitestReal), "vite", "package.json");
		const json = JSON.parse(readFileSync(vitePkg, "utf8")) as { version?: string };
		if (typeof json.version === "string") vite = json.version;
	} catch {
		vite = null;
	}
	return { vitest: read("vitest"), vite };
}

/**
 * Observe the ACTUAL resolution performed by the installed runner resolver.
 *
 * This loads the real config through the installed Vite (the same instance
 * Vitest 4.1.10 uses) and resolves each specifier through its plugin container.
 * It is an observation of the runner's resolver — not a reimplementation of
 * Node resolution — and it deliberately refuses rather than approximates.
 */
export async function observeRunnerResolution(
	repoRoot: string,
	configPath: string,
	baseDir: string,
	specifiers: readonly string[],
): Promise<{
	ok: boolean;
	version: string | null;
	observations: RunnerObservation[];
	reason: string | null;
}> {
	let viteEntry: string;
	try {
		const vitestReal = realpathSync(join(repoRoot, "node_modules", "vitest"));
		viteEntry = join(dirname(vitestReal), "vite", "dist", "node", "index.js");
	} catch (err) {
		return { ok: false, version: null, observations: [], reason: `installed vitest unresolvable: ${String(err)}` };
	}
	if (!existsSync(viteEntry)) {
		return { ok: false, version: null, observations: [], reason: `installed vite entry not found: ${viteEntry}` };
	}
	let created: { close: () => Promise<void>; pluginContainer: { resolveId: Function } } | null = null;
	let version: string | null = null;
	try {
		const vite = (await import(viteEntry)) as {
			version?: string;
			createServer: (o: Record<string, unknown>) => Promise<{ close: () => Promise<void>; pluginContainer: { resolveId: Function } }>;
		};
		version = typeof vite.version === "string" ? vite.version : null;
		created = await vite.createServer({
			configFile: configPath,
			root: baseDir,
			server: { middlewareMode: true },
			appType: "custom",
			logLevel: "error",
		});
		const importer = join(baseDir, "src", "sdk", "__afv_runner_resolution_probe__.ts");
		const observations: RunnerObservation[] = [];
		for (const spec of specifiers) {
			let resolvedId: string | null = null;
			let external = false;
			try {
				const r = (await created.pluginContainer.resolveId(spec, importer, { ssr: true })) as
					| { id: string; external?: boolean }
					| null;
				if (r) {
					resolvedId = r.id;
					external = Boolean(r.external);
				}
			} catch {
				resolvedId = null;
			}
			const realPath = resolvedId ? (realpathOrNull(resolvedId) ?? resolvedId) : null;
			observations.push({ specifier: spec, resolvedId, realPath, external, matchesArtifact: false });
		}
		return { ok: true, version, observations, reason: null };
	} catch (err) {
		return { ok: false, version, observations: [], reason: `runner resolver observation failed: ${String(err)}` };
	} finally {
		if (created) {
			try {
				await created.close();
			} catch {
				/* best effort */
			}
		}
	}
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
	const profile = options.routeProfile ?? null;
	const strict = profile !== null;
	const wantObservation = options.runnerObservation ?? strict;
	const diagnostics: string[] = [];
	const subject = gitSubject(repoRoot);
	const bunVersion = (() => {
		const r = spawnSync(process.execPath, ["--version"], { encoding: "utf8" });
		return r.status === 0 ? r.stdout.trim() : null;
	})();
	const runnerIdentity = readRunnerIdentity(repoRoot);

	const { aliases } = await loadConfigAliases(configPath);

	const artifacts: ResolvedArtifact[] = [];
	const unresolved: string[] = [];
	for (const specifier of specifiers) {
		const resolved = resolveSpecifier(specifier, aliases, baseDir);
		if (!resolved) {
			unresolved.push(specifier);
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
			// Content identity is bound at receipt finalization (after any rebuild),
			// not at resolution time — a compiled artifact is regenerated by the build.
			fileSha256: null,
		});
	}

	// --- C2-F2: resolve the route profile's required SOURCE-DIRECT inputs.
	// A source alias is bound as a source-direct identity and is NEVER added to
	// the compiled build closure. An unresolved/unreadable required source
	// identity is a refusal, never a diagnostic.
	if (profile) {
		for (const specifier of profile.requiredSourceDirectSpecifiers) {
			if (artifacts.some((a) => a.specifier === specifier)) continue;
			const resolved = resolveSpecifier(specifier, aliases, baseDir);
			if (!resolved) {
				unresolved.push(specifier);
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
				fileSha256: null,
			});
		}
	}

	const foreign = artifacts.filter((a) => a.kind === "foreign");
	const compiled = artifacts.filter((a) => a.kind === "compiled-dist");
	const sourceDirect = artifacts.filter((a) => a.kind === "source-direct");

	const workspace = discoverWorkspacePackages(repoRoot);
	const compiledNames = [...new Set(compiled.map((a) => a.packageName).filter((n): n is string => !!n))];
	const { order, missingDeps } = computeBuildClosure(compiledNames, workspace);

	// Per-package resolved required real paths (the identities the route consumes).
	const resolvedPathsByPackage = new Map<string, string[]>();
	for (const a of compiled) {
		if (!a.packageName) continue;
		const list = resolvedPathsByPackage.get(a.packageName) ?? [];
		list.push(a.realPath);
		resolvedPathsByPackage.set(a.packageName, list);
	}
	const sourceDirectFiles: FileHash[] = sourceDirect.map((a) => ({
		path: toPosix(relative(repoRoot, a.realPath)),
		realPath: a.realPath,
		sha256: sha256File(a.realPath) ?? "<unreadable>",
	}));
	let runnerObservations: RunnerObservation[] = [];
	let generationLog: { name: string; cleanedOutputRoot: string; requiredOutputs: string[] }[] = [];

	const done = (
		outcome: FreshnessOutcome,
		packages: PackageIdentity[],
		buildLog: { name: string; status: number; durationMs: number }[],
		correctiveAction: string | null,
	): PrepareResult => {
		const receiptArtifacts: ResolvedArtifact[] = artifacts.map((a) => ({
			...a,
			fileSha256: sha256File(a.realPath),
		}));
		const receipt: FreshnessReceipt = {
			schema: RECEIPT_SCHEMA,
			outcome,
			routeProfile: profile ? profile.name : null,
			subjectHead: subject.head,
			subjectTree: subject.tree,
			bunVersion,
			runnerIdentity,
			config: configPath,
			configDigest: sha256File(configPath),
			configAliasCount: aliases.length,
			baseDir,
			requestedSpecifiers: specifiers,
			artifacts: receiptArtifacts,
			runnerObservations,
			sourceDirectFiles,
			closureOrder: order,
			packages,
			generation: generationLog,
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

	// --- GATE-OWNED ROUTE PROFILE (F3): production authority, not caller choice.
	if (profile) {
		const expectedConfig = resolve(repoRoot, profile.config);
		const expectedBase = resolve(repoRoot, profile.baseDir);
		if (resolve(configPath) !== expectedConfig) {
			diagnostics.push(`route profile ${profile.name} requires config ${profile.config}, received ${configPath}`);
			return done("UNSUPPORTED_ROUTE", [], [], `Use the supported route config ${profile.config}.`);
		}
		if (resolve(baseDir) !== expectedBase) {
			diagnostics.push(
				`route profile ${profile.name} requires base dir ${profile.baseDir}, received ${baseDir}`,
			);
			return done("UNSUPPORTED_ROUTE", [], [], `Use the supported route base dir ${profile.baseDir}.`);
		}
		const required = [...profile.requiredSpecifiers];
		const given = [...specifiers];
		const missing = required.filter((s) => !given.includes(s));
		const extra = given.filter((s) => !required.includes(s));
		if (missing.length > 0 || extra.length > 0 || given.length !== required.length) {
			diagnostics.push(
				`route profile ${profile.name} owns specifier coverage: required=[${required.join(",")}] received=[${given.join(",")}]`,
			);
			return done("UNSUPPORTED_ROUTE", [], [], `Request exactly the profile's required specifiers.`);
		}
	}

	// --- F2: an unresolved REQUIRED identity is a refusal, never a diagnostic.
	if (unresolved.length > 0) {
		diagnostics.push(...unresolved.map((s) => `specifier unresolved: ${s}`));
		return done(
			"RESOLUTION_MISMATCH",
			[],
			[],
			"Resolve every required @cline/* specifier on the supported route.",
		);
	}

	if (foreign.length > 0) {
		diagnostics.push(...foreign.map((f) => `foreign/unsupported resolved artifact: ${f.realPath}`));
		return done("UNSUPPORTED_ROUTE", [], [], "Resolve the covered specifiers inside this checkout's sdk/packages (dist or source).");
	}
	if (missingDeps.length > 0) {
		diagnostics.push(...missingDeps.map((d) => `missing workspace package for closure: ${d}`));
		return done("RESOLUTION_MISMATCH", [], [], "Ensure the compiled closure packages exist under sdk/packages.");
	}

	// --- F2/F3: strict profile classification (compiled-required must be compiled;
	// classified specifiers must have their verified kind, not an assumed one).
	if (profile) {
		for (const spec of profile.requiredSpecifiers) {
			const art = artifacts.find((a) => a.specifier === spec);
			if (!art) {
				diagnostics.push(`required specifier missing from resolution: ${spec}`);
				return done("RESOLUTION_MISMATCH", [], [], `Resolve required specifier ${spec}.`);
			}
			if (art.kind !== "compiled-dist") {
				diagnostics.push(
					`required specifier ${spec} classified ${art.kind}, expected compiled-dist on the supported route`,
				);
				return done("RESOLUTION_MISMATCH", [], [], `The supported route must consume the compiled ${spec}.`);
			}
		}
		for (const spec of profile.requiredSourceDirectSpecifiers) {
			const art = artifacts.find((a) => a.specifier === spec);
			if (!art) {
				diagnostics.push(`required source-direct specifier missing from resolution: ${spec}`);
				return done("RESOLUTION_MISMATCH", [], [], `Resolve required source-direct specifier ${spec}.`);
			}
			if (art.kind !== "source-direct") {
				diagnostics.push(
					`required source-direct specifier ${spec} classified ${art.kind}, expected source-direct on the supported route`,
				);
				return done(
					"RESOLUTION_MISMATCH",
					[],
					[],
					`The supported route must consume ${spec} as source-direct (not a compiled dist artifact).`,
				);
			}
		}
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
	generationLog = [];

	for (const name of order) {
		const dir = workspace.get(name);
		if (!dir) {
			diagnostics.push(`closure package dir missing: ${name}`);
			return done("RESOLUTION_MISMATCH", before, buildLog, "Ensure the compiled closure packages exist under sdk/packages.");
		}
		// --- F1: prepare the owned generated output root so pre-existing bytes can
		// never be mistaken for newly produced output.
		const prep = prepareOwnedOutputRoot(repoRoot, dir);
		if (!prep.ok) {
			diagnostics.push(`owned generated output root not verifiable for ${name}: ${prep.reason}`);
			return done(
				"BUILD_FAILED",
				before,
				buildLog,
				`Refuse: ${name} generated output root is ambiguous/foreign; qualification cannot proceed.`,
			);
		}
		const required = requiredOutputsForPackage(dir, resolvedPathsByPackage.get(name) ?? []);
		const t0 = Date.now();
		const res = runPackageBuild(dir);
		buildLog.push({ name, status: res.status, durationMs: Date.now() - t0 });
		generationLog.push({
			name,
			cleanedOutputRoot: toPosix(relative(repoRoot, prep.distDir)),
			requiredOutputs: required,
		});
		if (res.status !== 0) {
			diagnostics.push(`build failed for ${name}: exit ${res.status}`);
			const tail = `${res.stderr}\n${res.stdout}`.trim().split("\n").slice(-8).join("\n");
			diagnostics.push(`build output tail: ${tail}`);
			return done("BUILD_FAILED", before, buildLog, `Fix the ${name} build before qualifying a witness.`);
		}
		for (const entry of required) {
			const outPath = join(dir, entry);
			if (!isProducedRegularOutput(outPath)) {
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

	// --- F3/R03: observe the ACTUAL runner resolution and require correspondence
	// with the resolved required artifact identities.
	if (wantObservation) {
		const observed = await observeRunnerResolution(repoRoot, configPath, baseDir, specifiers);
		if (!observed.ok) {
			diagnostics.push(`runner resolution observation unavailable: ${observed.reason}`);
			if (strict) {
				return done(
					"UNSUPPORTED_ROUTE",
					after,
					buildLog,
					"The supported route requires an observed runner resolver; qualification refused.",
				);
			}
		}
		runnerObservations = observed.observations.map((obs) => {
			const art = artifacts.find((a) => a.specifier === obs.specifier);
			return { ...obs, matchesArtifact: Boolean(art && obs.realPath !== null && obs.realPath === art.realPath) };
		});
		if (strict && observed.ok) {
			for (const obs of runnerObservations) {
				if (obs.realPath === null) {
					diagnostics.push(`runner did not resolve required specifier: ${obs.specifier}`);
					return done(
						"RESOLUTION_MISMATCH",
						after,
						buildLog,
						`The runner did not resolve required specifier ${obs.specifier}.`,
					);
				}
				if (!obs.matchesArtifact) {
					const art = artifacts.find((a) => a.specifier === obs.specifier);
					diagnostics.push(
						`runner resolved ${obs.specifier} to ${obs.realPath}, artifact identity was ${art?.realPath ?? "<none>"}`,
					);
					return done(
						"RESOLUTION_MISMATCH",
						after,
						buildLog,
						`Runner/artifact correspondence failed for ${obs.specifier}.`,
					);
				}
			}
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
	// Config identity: the relevant config bytes must be unchanged.
	const liveConfigDigest = sha256File(receipt.config);
	if (liveConfigDigest === null) return `config unreadable: ${receipt.config}`;
	if (receipt.configDigest !== null && liveConfigDigest !== receipt.configDigest) {
		return `config identity changed for ${receipt.config}`;
	}
	// C2-R01/W1.4: live source-subject identity. When the receipt recorded a git
	// subject (the production checkout), a HEAD/TREE change during the window
	// invalidates qualification. Fixtures outside a git work-tree record a null
	// subject and are skipped rather than falsely compared.
	if (receipt.subjectHead !== null || receipt.subjectTree !== null) {
		const liveSubject = gitSubject(repoRoot);
		if (liveSubject.head === null || liveSubject.tree === null) {
			return `subject identity unavailable: recorded=${receipt.subjectHead}/${receipt.subjectTree}`;
		}
		if (receipt.subjectHead !== null && liveSubject.head !== receipt.subjectHead) {
			return `subject head changed: recorded=${receipt.subjectHead} now=${liveSubject.head}`;
		}
		if (receipt.subjectTree !== null && liveSubject.tree !== receipt.subjectTree) {
			return `subject tree changed: recorded=${receipt.subjectTree} now=${liveSubject.tree}`;
		}
	}
	// Runner identity must be the same installed runner.
	const liveRunner = readRunnerIdentity(repoRoot);
	if (
		liveRunner.vitest !== receipt.runnerIdentity.vitest ||
		liveRunner.vite !== receipt.runnerIdentity.vite
	) {
		return `runner identity changed: recorded=${JSON.stringify(receipt.runnerIdentity)} now=${JSON.stringify(liveRunner)}`;
	}
	// Also confirm the recorded artifacts still resolve to the same real path AND
	// still carry the recorded bytes (no stale PASS against changed content).
	const { aliases } = await loadConfigAliases(receipt.config);
	const baseDir = receipt.baseDir || dirname(receipt.config);
	for (const art of receipt.artifacts) {
		const resolved = resolveSpecifier(art.specifier, aliases, baseDir);
		if (!resolved) return `artifact no longer resolves: ${art.specifier}`;
		if (resolved.realPath !== art.realPath) {
			return `artifact realpath changed for ${art.specifier}: ${art.realPath} -> ${resolved.realPath}`;
		}
		if (art.fileSha256 !== null) {
			const liveSha = sha256File(art.realPath);
			if (liveSha === null) return `artifact unreadable: ${art.realPath}`;
			if (liveSha !== art.fileSha256) {
				return `artifact content changed for ${art.specifier}: ${art.realPath}`;
			}
		}
	}
	// Source-direct inputs (e.g. the core alias stub) must be unchanged too:
	// same realpath identity AND same bytes (C2-F2/R01).
	for (const f of receipt.sourceDirectFiles ?? []) {
		const abs = isAbsolute(f.path) ? f.path : join(repoRoot, f.path);
		const liveReal = realpathOrNull(abs);
		if (liveReal === null) return `source-direct file unreadable: ${f.path}`;
		if (f.realPath && liveReal !== f.realPath) {
			return `source-direct realpath changed: ${f.path} -> ${liveReal}`;
		}
		const liveSha = sha256File(abs);
		if (liveSha === null) return `source-direct file unreadable: ${f.path}`;
		if (liveSha !== f.sha256) return `source-direct content changed: ${f.path}`;
	}
	return null;
}

/** Full canonical receipt digest (binds the COMPLETE receipt, not a summary). */
export function receiptDigest(receipt: FreshnessReceipt): string {
	return sha256Hex(JSON.stringify(receipt));
}

interface CliArgs {
	config: string;
	baseDir: string;
	specifiers: string[];
	/**
	 * ACT-CLINEMM-ESPC-03-C1-C14 — W3 (§2.3): OPTIONAL request to bind the
	 * GATE-OWNED route profile. Absent = the incumbent diagnostic preparation
	 * (routeProfile null, no route-profile authority). Present = the caller asks
	 * for the supported production qualification route, and the profile itself
	 * still decides whether the request is accepted (any other name is refused
	 * before any artifact preparation).
	 */
	routeProfile: string | null;
}

function parseCli(argv: string[]): CliArgs {
	const configIdx = argv.indexOf("--config");
	const baseIdx = argv.indexOf("--base-dir");
	const specIdx = argv.indexOf("--specifiers");
	const profileIdx = argv.indexOf("--route-profile");
	const config = configIdx >= 0 ? argv[configIdx + 1] : "apps/vscode/vitest.config.ts";
	const baseDir = baseIdx >= 0 ? argv[baseIdx + 1] : "apps/vscode";
	const routeProfileRaw = profileIdx >= 0 ? (argv[profileIdx + 1] ?? "") : null;
	const routeProfile = profileIdx >= 0 ? routeProfileRaw : null;
	const specifiers =
		specIdx >= 0
			? argv[specIdx + 1]
					.split(",")
					.map((s) => s.trim())
					.filter((s) => s.length > 0)
			: ["@cline/agents", "@cline/shared", "@cline/llms"];
	return { config, baseDir, specifiers, routeProfile };
}

async function main(): Promise<void> {
	const repoRoot = process.cwd();
	const args = parseCli(process.argv.slice(2));
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (§2.3): the gate-owned route profile is the
	// ONLY production qualification authority. A caller can REQUEST it, but a
	// request naming anything else is refused BEFORE any artifact preparation, so
	// an unsupported route can never produce a receipt at all.
	const requestedProfile = args.routeProfile !== null;
	const profile = SUPPORTED_ROUTE_PROFILE;
	if (requestedProfile && args.routeProfile !== profile.name) {
		process.stdout.write(
			`${JSON.stringify(
				{
					outcome: "UNSUPPORTED_ROUTE",
					ok: false,
					correctiveAction: `The only supported route profile is '${profile.name}'.`,
					receipt: null,
				},
				null,
				2,
			)}\n`,
		);
		process.exit(1);
	}
	const configPath = resolve(repoRoot, args.config);
	const baseDir = resolve(repoRoot, args.baseDir);
	const result = await prepareFreshSdkArtifacts({
		repoRoot,
		configPath,
		baseDir,
		specifiers: args.specifiers,
		routeProfile: requestedProfile ? profile : null,
	});
	const out = {
		outcome: result.outcome,
		ok: result.ok,
		correctiveAction: result.correctiveAction,
		receipt: {
			...result.receipt,
			// Normalize identities to checkout-relative paths for persistence. The
			// route config/baseDir are recorded as the gate-owned profile names, and
			// each package dist file is recorded as a checkout-relative path (not
			// package-relative), so a persisted receipt binds the same repository
			// artifact identities an independent receiver re-checks.
			config: toPosix(relative(repoRoot, result.receipt.config)),
			baseDir: toPosix(relative(repoRoot, result.receipt.baseDir)),
			packages: result.receipt.packages.map((p) => {
				const dir = p.dir === "<missing>" ? p.dir : toPosix(relative(repoRoot, p.dir));
				return {
					...p,
					dir,
					distFiles:
						p.dir === "<missing>"
							? p.distFiles
							: p.distFiles.map((f) => ({
									...f,
									path: toPosix(relative(repoRoot, resolve(p.dir, f.path))),
								})),
				};
			}),
		},
	};
	process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
	process.exit(result.exitCode);
}

if (import.meta.main) {
	await main();
}
